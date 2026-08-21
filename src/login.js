import './styles/style.css';
import { signInWithPassword, signInWithGoogle, sendPasswordReset, getSession } from './auth/authService.js';

const messageEl = document.getElementById('login-message');

const params = new URLSearchParams(window.location.search);
const erro = params.get('erro');
if (erro === 'acesso-negado') {
  messageEl.textContent = 'Sua conta está inativa ou não foi encontrada. Contate o administrador.';
  messageEl.classList.add('error');
} else if (erro === 'professor-nao-cadastrado') {
  messageEl.textContent = 'Seu e-mail institucional não está cadastrado ou está desativado.';
  messageEl.classList.add('error');
}

// Se já existe sessão válida, vai direto para o painel.
getSession().then((session) => {
  if (session) window.location.href = '/index.html';
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('login-btn');
  btn.disabled = true;
  btn.textContent = 'Entrando...';
  try {
    await signInWithPassword(
      document.getElementById('email').value.trim(),
      document.getElementById('password').value
    );
    window.location.href = '/index.html';
  } catch (err) {
    messageEl.textContent = 'E-mail ou senha inválidos.';
    messageEl.className = 'field-hint error';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Entrar';
  }
});

document.getElementById('google-btn').addEventListener('click', async () => {
  try {
    await signInWithGoogle();
  } catch (err) {
    messageEl.textContent = 'Não foi possível iniciar o login com Google: ' + err.message;
    messageEl.className = 'field-hint error';
  }
});

document.getElementById('forgot-btn').addEventListener('click', async () => {
  const email = document.getElementById('email').value.trim();
  if (!email) {
    messageEl.textContent = 'Informe seu e-mail no campo acima para recuperar a senha.';
    messageEl.className = 'field-hint';
    return;
  }
  try {
    await sendPasswordReset(email);
    messageEl.textContent = 'Enviamos um link de recuperação para o seu e-mail.';
    messageEl.className = 'field-hint ok';
  } catch (err) {
    messageEl.textContent = err.message;
    messageEl.className = 'field-hint error';
  }
});
