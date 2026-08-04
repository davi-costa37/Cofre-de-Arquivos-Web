import { firebaseConfig, isConfigured, auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  onAuthStateChanged, signOut, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, setDoc, updateDoc, deleteDoc, doc, query, where,
  onSnapshot, orderBy, serverTimestamp, getDocs, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const CATEGORIES = ["Geral", "Documentos", "Imagens", "Vídeos", "Áudio", "Planilhas", "Outros"];

if (!isConfigured) {
  document.getElementById("config-warning").style.display = "block";
} else {
  const authScreen = document.getElementById("auth-screen");
  const appScreen = document.getElementById("app-screen");
  const topbar = document.getElementById("topbar");
  const userbox = document.getElementById("userbox");
  const authError = document.getElementById("auth-error");

  /* ================= AUTENTICAÇÃO ================= */

  document.getElementById("btn-signup").onclick = () => runAuth(createUserWithEmailAndPassword);
  document.getElementById("btn-login").onclick = () => runAuth(signInWithEmailAndPassword);
  document.getElementById("btn-forgot").onclick = handleForgotPassword;

  function runAuth(fn) {
    setAuthMessage("", false);
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    if (!email || !password) {
      setAuthMessage("Preencha e-mail e senha.", false);
      return;
    }
    fn(auth, email, password).catch(err => {
      setAuthMessage(traduzErro(err.code), false);
    });
  }

  function handleForgotPassword() {
    setAuthMessage("", false);
    const email = document.getElementById("email").value.trim();
    if (!email) {
      setAuthMessage("Digite seu e-mail no campo acima e clique novamente em \"Esqueci minha senha\".", false);
      return;
    }
    sendPasswordResetEmail(auth, email)
      .then(() => {
        setAuthMessage("Enviamos um e-mail com instruções para redefinir sua senha.", true);
      })
      .catch(err => {
        setAuthMessage(traduzErro(err.code), false);
      });
  }

  function setAuthMessage(text, success) {
    authError.textContent = text;
    authError.classList.toggle("success", success);
  }

  function traduzErro(code) {
    const mapa = {
      "auth/email-already-in-use": "Este e-mail já está cadastrado.",
      "auth/invalid-email": "E-mail inválido.",
      "auth/weak-password": "A senha precisa ter ao menos 6 caracteres.",
      "auth/invalid-credential": "E-mail ou senha incorretos.",
      "auth/wrong-password": "E-mail ou senha incorretos.",
      "auth/user-not-found": "E-mail ou senha incorretos.",
      "auth/missing-email": "Digite um e-mail.",
    };
    return mapa[code] || "Ocorreu um erro. Tente novamente.";
  }

  /* ================= ESTADO DA LISTA ================= */

  let unsubscribeFiles = null;
  let allFiles = [];        // todos os arquivos do usuário (dados vindos do Firestore)
  let searchTerm = "";
  let categoryFilter = "";  // "" = todas
  let onlyFavorites = false;
  const PAGE_SIZE = 10;
  let visibleCount = PAGE_SIZE;

  onAuthStateChanged(auth, (user) => {
    if (user) {
      authScreen.style.display = "none";
      appScreen.style.display = "block";
      topbar.style.display = "flex";
      userbox.innerHTML = `<span>${user.email}</span>`;
      const btn = document.createElement("button");
      btn.className = "ghost";
      btn.textContent = "Sair";
      btn.onclick = () => signOut(auth);
      userbox.appendChild(btn);

      setupCategorySelects();
      setupToolbarListeners();
      watchFiles(user.uid);
    } else {
      authScreen.style.display = "block";
      appScreen.style.display = "none";
      topbar.style.display = "none";
      if (unsubscribeFiles) unsubscribeFiles();
      allFiles = [];
      visibleCount = PAGE_SIZE;
    }
  });

  function setupCategorySelects() {
    const uploadSelect = document.getElementById("upload-category");
    const filterSelect = document.getElementById("category-filter");
    uploadSelect.innerHTML = CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join("");
    filterSelect.innerHTML = `<option value="">Todas as categorias</option>` +
      CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join("");
  }

  function setupToolbarListeners() {
    const searchInput = document.getElementById("search-input");
    const categorySelect = document.getElementById("category-filter");
    const favBtn = document.getElementById("btn-fav-filter");

    searchInput.oninput = () => {
      searchTerm = searchInput.value.trim().toLowerCase();
      visibleCount = PAGE_SIZE;
      applyFiltersAndRender();
    };
    categorySelect.onchange = () => {
      categoryFilter = categorySelect.value;
      visibleCount = PAGE_SIZE;
      applyFiltersAndRender();
    };
    favBtn.onclick = () => {
      onlyFavorites = !onlyFavorites;
      favBtn.classList.toggle("active", onlyFavorites);
      visibleCount = PAGE_SIZE;
      applyFiltersAndRender();
    };
  }

  /* ================= LEITURA EM TEMPO REAL ================= */

  function watchFiles(uid) {
    const q = query(
      collection(db, "files"),
      where("uid", "==", uid),
      orderBy("createdAt", "desc")
    );
    unsubscribeFiles = onSnapshot(q,
      (snap) => {
        allFiles = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        applyFiltersAndRender();
      },
      (err) => {
        console.error("Erro ao carregar arquivos:", err);
        const empty = document.getElementById("empty-state");
        const table = document.getElementById("file-table");
        table.style.display = "none";
        empty.style.display = "block";
        document.getElementById("pagination").innerHTML = "";
        if (err.code === "failed-precondition") {
          empty.innerHTML = `Falta criar um índice no Firestore para esta consulta.<br>Abra o console do navegador (F12) — o Firebase mostra ali um link pronto para criar o índice automaticamente.<br><small style="opacity:.7">${escapeHtml(err.message)}</small>`;
        } else if (err.code === "permission-denied") {
          empty.textContent = "Sem permissão para ler os arquivos. Confira as regras do Firestore.";
        } else {
          empty.textContent = "Erro ao carregar arquivos: " + err.message;
        }
      }
    );
  }

  /* ================= FILTROS + RENDER ================= */

  function applyFiltersAndRender() {
    let filtered = allFiles;

    if (searchTerm) {
      filtered = filtered.filter(f => f.name.toLowerCase().includes(searchTerm));
    }
    if (categoryFilter) {
      filtered = filtered.filter(f => (f.category || "Geral") === categoryFilter);
    }
    if (onlyFavorites) {
      filtered = filtered.filter(f => f.favorite === true);
    }

    renderFiles(filtered);
  }

  function renderFiles(filtered) {
    const list = document.getElementById("file-list");
    const table = document.getElementById("file-table");
    const empty = document.getElementById("empty-state");
    const count = document.getElementById("file-count");
    const paginationEl = document.getElementById("pagination");

    count.textContent = filtered.length + (filtered.length === 1 ? " item" : " itens") +
      (filtered.length !== allFiles.length ? ` de ${allFiles.length}` : "");

    if (filtered.length === 0) {
      table.style.display = "none";
      empty.style.display = "block";
      empty.textContent = allFiles.length === 0
        ? "Nenhum arquivo ainda. O cofre está vazio."
        : "Nenhum arquivo encontrado com esses filtros.";
      list.innerHTML = "";
      paginationEl.innerHTML = "";
      return;
    }

    table.style.display = "table";
    empty.style.display = "none";

    const visible = filtered.slice(0, visibleCount);

    list.innerHTML = "";
    visible.forEach(data => {
      const tr = document.createElement("tr");
      const date = data.createdAt?.toDate ? data.createdAt.toDate().toLocaleString("pt-BR") : "—";

      tr.innerHTML = `
        <td class="fav-col"></td>
        <td class="name">${escapeHtml(data.name)}</td>
        <td class="row-category"></td>
        <td class="meta">${formatBytes(data.size)}</td>
        <td class="meta">${date}</td>
        <td class="actions"></td>
      `;

      // estrela de favorito
      const favCell = tr.querySelector(".fav-col");
      const favBtn = document.createElement("button");
      favBtn.className = "fav-btn" + (data.favorite ? " active" : "");
      favBtn.textContent = data.favorite ? "★" : "☆";
      favBtn.title = data.favorite ? "Remover dos favoritos" : "Adicionar aos favoritos";
      favBtn.onclick = async () => {
        favBtn.disabled = true;
        try {
          await updateDoc(doc(db, "files", data.id), { favorite: !data.favorite });
        } catch (err) {
          alert("Erro ao atualizar favorito: " + err.message);
        } finally {
          favBtn.disabled = false;
        }
      };
      favCell.appendChild(favBtn);

      // select de categoria
      const catCell = tr.querySelector(".row-category");
      const catSelect = document.createElement("select");
      catSelect.innerHTML = CATEGORIES.map(c =>
        `<option value="${c}" ${c === (data.category || "Geral") ? "selected" : ""}>${c}</option>`
      ).join("");
      catSelect.onchange = async () => {
        try {
          await updateDoc(doc(db, "files", data.id), { category: catSelect.value });
        } catch (err) {
          alert("Erro ao atualizar categoria: " + err.message);
        }
      };
      catCell.appendChild(catSelect);

      // ações: baixar / excluir
      const actionsCell = tr.querySelector(".actions");

      const dlBtn = document.createElement("button");
      dlBtn.className = "ghost";
      dlBtn.textContent = "Baixar";
      dlBtn.onclick = async () => {
        dlBtn.disabled = true;
        const originalText = dlBtn.textContent;
        try {
          await downloadFile(data.id, data, dlBtn);
        } catch (err) {
          alert("Erro ao baixar: " + err.message);
        } finally {
          dlBtn.disabled = false;
          dlBtn.textContent = originalText;
        }
      };
      actionsCell.appendChild(dlBtn);

      const delBtn = document.createElement("button");
      delBtn.textContent = "Excluir";
      delBtn.onclick = async () => {
        if (!confirm(`Excluir "${data.name}"?`)) return;
        delBtn.disabled = true;
        delBtn.textContent = "Excluindo...";
        try {
          await deleteFileWithChunks(data.id);
        } catch (err) {
          alert("Erro ao excluir: " + err.message);
          delBtn.disabled = false;
          delBtn.textContent = "Excluir";
        }
      };
      actionsCell.appendChild(delBtn);

      list.appendChild(tr);
    });

    renderPagination(filtered.length);
  }

  function renderPagination(totalCount) {
    const paginationEl = document.getElementById("pagination");
    paginationEl.innerHTML = "";

    if (totalCount <= PAGE_SIZE) return;

    const totalPages = Math.ceil(totalCount / PAGE_SIZE);
    const currentPage = Math.min(Math.ceil(visibleCount / PAGE_SIZE), totalPages);

    // Se ainda há mais itens além do que está visível, mostra "Exibir mais"
    if (visibleCount < totalCount) {
      const moreBtn = document.createElement("button");
      moreBtn.className = "load-more";
      moreBtn.textContent = `Exibir mais (${totalCount - visibleCount} restantes)`;
      moreBtn.onclick = () => {
        visibleCount += PAGE_SIZE;
        applyFiltersAndRender();
      };
      paginationEl.appendChild(moreBtn);
      return;
    }

    // Quando tudo já foi exibido, mostra navegação numérica para saltar entre páginas
    for (let p = 1; p <= totalPages; p++) {
      const pBtn = document.createElement("button");
      pBtn.textContent = String(p);
      if (p === currentPage) pBtn.classList.add("active");
      pBtn.onclick = () => {
        visibleCount = p * PAGE_SIZE;
        applyFiltersAndRender();
        document.getElementById("file-table").scrollIntoView({ behavior: "smooth", block: "start" });
      };
      paginationEl.appendChild(pBtn);
    }
  }

  /* ================= DOWNLOAD / EXCLUSÃO ================= */

  async function downloadFile(fileId, data, btn) {
    btn.textContent = "Baixando...";
    const chunksSnap = await getDocs(
      query(collection(db, "files", fileId, "chunks"), orderBy("index"))
    );
    const parts = chunksSnap.docs.map(c => c.data().data);
    const base64Content = parts.join("");
    const dataUrl = `data:${data.type};base64,${base64Content}`;

    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = data.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function deleteFileWithChunks(fileId) {
    const chunksSnap = await getDocs(collection(db, "files", fileId, "chunks"));
    const batch = writeBatch(db);
    chunksSnap.docs.forEach(c => batch.delete(c.ref));
    batch.delete(doc(db, "files", fileId));
    await batch.commit();
  }

  /* ================= HELPERS ================= */

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function formatBytes(bytes) {
    if (!bytes) return "0 B";
    const units = ["B", "KB", "MB"];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
    return bytes.toFixed(1) + " " + units[i];
  }

  /* ================= UPLOAD ================= */

  const MAX_SIZE = 20 * 1024 * 1024; // 20MB
  const CHUNK_SIZE = 700 * 1024;     // ~700KB de base64 por pedaço

  const drop = document.getElementById("drop");
  const fileInput = document.getElementById("fileInput");
  const progress = document.getElementById("upload-progress");

  drop.onclick = () => fileInput.click();
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("hover"); };
  drop.ondragleave = () => drop.classList.remove("hover");
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove("hover");
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  };
  fileInput.onchange = () => {
    if (fileInput.files.length) handleFile(fileInput.files[0]);
    fileInput.value = "";
  };

  function handleFile(file) {
    if (file.size > MAX_SIZE) {
      progress.textContent = `Arquivo grande demais (${formatBytes(file.size)}). Máximo ${formatBytes(MAX_SIZE)}.`;
      setTimeout(() => progress.textContent = "", 4000);
      return;
    }
    const user = auth.currentUser;
    if (!user) return;

    const category = document.getElementById("upload-category").value || "Geral";

    progress.textContent = "Lendo arquivo...";
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = reader.result;
        const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
        const chunks = [];
        for (let i = 0; i < base64.length; i += CHUNK_SIZE) {
          chunks.push(base64.slice(i, i + CHUNK_SIZE));
        }

        const fileRef = doc(collection(db, "files"));
        await setDoc(fileRef, {
          uid: user.uid,
          name: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
          category,
          favorite: false,
          chunkCount: chunks.length,
          createdAt: serverTimestamp()
        });

        for (let i = 0; i < chunks.length; i++) {
          progress.textContent = `Enviando... (${i + 1}/${chunks.length})`;
          await setDoc(doc(db, "files", fileRef.id, "chunks", String(i)), {
            index: i,
            data: chunks[i]
          });
        }

        progress.textContent = "Enviado.";
        setTimeout(() => progress.textContent = "", 2000);
      } catch (err) {
        progress.textContent = "Erro ao enviar: " + err.message;
      }
    };
    reader.onerror = () => { progress.textContent = "Erro ao ler o arquivo."; };
    reader.readAsDataURL(file);
  }
}
