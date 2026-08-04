# Arquivo — cofre de arquivos

Site simples para armazenar arquivos com login por e-mail/senha (Firebase Authentication) e conteúdo guardado no Firestore.

## Estrutura do projeto

```
arquivo-site/
├── index.html         → estrutura da página
├── style.css           → todo o visual (tema "arquivo/cofre")
├── firebase-config.js  → onde você cola as credenciais do seu projeto Firebase
├── app.js               → lógica: login, cadastro, upload, listagem, download, exclusão
├── firestore.rules      → regras de segurança para colar no Console do Firebase
└── README.md            → este arquivo
```

## Como o armazenamento funciona

Como não estamos usando o **Firebase Storage**, os arquivos são convertidos para texto (base64) e divididos em **pedaços (chunks)** de ~700 KB cada, porque cada documento do Firestore aceita no máximo 1 MB.

A estrutura no Firestore fica assim:

```
files/{fileId}                    → metadados: uid, name, size, type, chunkCount, createdAt
files/{fileId}/chunks/{index}     → { index: 0, data: "trecho em base64..." }
                                     { index: 1, data: "trecho em base64..." }
                                     ...
```

- **Upload**: o arquivo é lido, convertido para base64, fatiado em pedaços e cada pedaço vira um documento na subcoleção `chunks`.
- **Download**: o site busca todos os pedaços daquele arquivo, ordenados por `index`, junta tudo de novo em um único base64 e gera o download.
- **Exclusão**: apaga o documento principal e todos os pedaços (em lote, com `writeBatch`).

Isso permite arquivos bem maiores que antes. O limite atual no código é **20 MB por arquivo** (`MAX_SIZE` em `app.js`) — número escolhido para não gerar dezenas de pedaços e deixar o upload/download muito lento, mas você pode aumentar editando essa constante. Vale lembrar que cada pedaço é uma leitura/escrita separada no Firestore, então arquivos muito grandes ficam mais lentos e consomem mais da sua cota gratuita de operações.

Se no futuro isso não for suficiente, o caminho mais robusto é migrar para o **Firebase Storage**, que não tem esse limite de 1 MB por unidade e é feito sob medida para arquivos — o Firestore passaria a guardar só os metadados e a URL.

## Passo a passo para configurar

### 1. Criar o projeto no Firebase
1. Acesse [console.firebase.google.com](https://console.firebase.google.com)
2. Clique em **Adicionar projeto** e siga os passos (pode desativar o Google Analytics se não for usar)

### 2. Registrar um app Web
1. Dentro do projeto, clique no ícone **</>** (Web) para adicionar um app
2. Dê um apelido ao app e clique em **Registrar app**
3. Copie o objeto `firebaseConfig` que aparece na tela

### 3. Colar a configuração
Abra o arquivo `firebase-config.js` e substitua:

```js
export const firebaseConfig = {
  apiKey: "SEU_API_KEY_AQUI",
  authDomain: "SEU_PROJETO.firebaseapp.com",
  projectId: "SEU_PROJETO",
  storageBucket: "SEU_PROJETO.appspot.com",
  messagingSenderId: "SEU_SENDER_ID",
  appId: "SEU_APP_ID"
};
```

pelos valores reais copiados no passo anterior.

### 4. Ativar autenticação por e-mail/senha
1. No menu lateral do Console, vá em **Authentication** → **Sign-in method** (ou "Método de login")
2. Ative o provedor **E-mail/senha**

### 5. Criar o Firestore e aplicar as regras
1. No menu lateral, vá em **Firestore Database** → **Criar banco de dados**
2. Escolha o modo de produção e a região mais próxima de você
3. Vá na aba **Regras** e substitua o conteúdo pelo que está em `firestore.rules` deste projeto:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /files/{fileId} {
      allow read, delete: if request.auth != null && request.auth.uid == resource.data.uid;
      allow create: if request.auth != null && request.auth.uid == request.resource.data.uid;
      allow update: if false;
    }
  }
}
```

4. Clique em **Publicar**

Essas regras garantem que cada pessoa só consegue ler, criar e excluir os próprios arquivos — nunca os de outra conta.

### 6. Rodar o site
Como o app usa módulos JavaScript (`type="module"`), ele precisa ser servido por um servidor local (não funciona abrindo o `index.html` direto pelo `file://`). Algumas opções simples:

- **VS Code**: instale a extensão "Live Server" e clique em "Go Live"
- **Python**: rode `python3 -m http.server` dentro da pasta `arquivo-site` e acesse `http://localhost:8000`
- **Node**: rode `npx serve` dentro da pasta

### 7. Publicar de verdade (opcional)
Para colocar no ar, o mais simples é o próprio **Firebase Hosting**:

```bash
npm install -g firebase-tools
firebase login
firebase init hosting
firebase deploy
```

## Uso do site

- **Criar conta / Entrar**: informe e-mail e senha na tela inicial
- **Esqueci minha senha**: digite o e-mail no campo correspondente e clique em "Esqueci minha senha" — o Firebase envia um link de redefinição para essa caixa de entrada
- **Enviar arquivo**: escolha a categoria no seletor acima da área de envio, depois arraste um arquivo para a área tracejada ou clique nela para escolher do computador
- **Buscar**: digite parte do nome no campo de busca para filtrar a lista em tempo real
- **Filtrar por categoria**: use o seletor de categorias na barra de ferramentas
- **Favoritos**: clique na estrela ao lado de qualquer arquivo para marcar/desmarcar; use o botão "★ Favoritos" na barra de ferramentas para ver só os marcados
- **Trocar categoria depois do envio**: use o seletor de categoria na própria linha do arquivo
- **Paginação**: a lista mostra 10 arquivos por vez. Clique em "Exibir mais" para carregar mais; depois que todos os itens já foram carregados, aparecem números de página para pular direto para qualquer trecho da lista
- **Baixar**: clique em "Baixar" na linha do arquivo desejado
- **Excluir**: clique em "Excluir" e confirme
- **Sair**: botão "Sair" no canto superior direito

## Possíveis melhorias futuras
- Migrar para Firebase Storage para permitir arquivos maiores
- Adicionar login com Google
- Adicionar subpastas dentro de cada categoria
- Permitir categorias personalizadas (além da lista fixa atual)
