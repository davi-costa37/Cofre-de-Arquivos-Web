'use strict';

// Portfólio: filtros, tema, menu e utilitários.
document.addEventListener('DOMContentLoaded', () => {
    const root = document.documentElement;
    const themeToggle = document.querySelector('#themeToggle');
    const filterButtons = document.querySelectorAll('[data-filter]');
    const projects = document.querySelectorAll('.project-item');
    const feedback = document.querySelector('#filterFeedback');
    const year = document.querySelector('#year');
    const copyButton = document.querySelector('#copyEmail');
    const email = 'daviadscosta@gmail.com';
    const savedTheme = localStorage.getItem('portfolio-theme');

    function setTheme(theme) {
        root.setAttribute('data-bs-theme', theme);
        localStorage.setItem('portfolio-theme', theme);
        const icon = themeToggle.querySelector('i');
        icon.className = theme === 'dark' ? 'bi bi-sun' : 'bi bi-moon-stars';
        themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro');
        themeToggle.title = themeToggle.getAttribute('aria-label');
    }

    setTheme(savedTheme === 'light' ? 'light' : 'dark');

    themeToggle.addEventListener('click', () => {
        const nextTheme = root.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
        setTheme(nextTheme);
    });

    filterButtons.forEach((button) => {
        button.addEventListener('click', () => {
            const selected = button.dataset.filter;
            let count = 0;

            filterButtons.forEach((item) => {
                const active = item === button;
                item.classList.toggle('active', active);
                item.setAttribute('aria-pressed', String(active));
            });

            projects.forEach((project) => {
                const visible = selected === 'todos' || project.dataset.category === selected;
                project.hidden = !visible;
                if (visible) count += 1;
            });

            feedback.textContent = `${count} ${count === 1 ? 'projeto exibido' : 'projetos exibidos'}.`;
        });
    });

    year.textContent = String(new Date().getFullYear());

    copyButton.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(email);
            const toastElement = document.querySelector('#copyToast');
            bootstrap.Toast.getOrCreateInstance(toastElement, { delay: 2500 }).show();
        } catch (error) {
            window.location.href = `mailto:${email}`;
        }
    });

    const menu = document.querySelector('#mainNav');
    document.querySelectorAll('#mainNav a[href^="#"]').forEach((link) => {
        link.addEventListener('click', () => {
            if (menu.classList.contains('show')) {
                bootstrap.Collapse.getOrCreateInstance(menu, { toggle: false }).hide();
            }
        });
    });
});
