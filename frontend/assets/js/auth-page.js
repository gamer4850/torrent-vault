import { mountLayout } from "./components.js";
import { login, register } from "./auth.js";
import { api } from "./api.js";
import { escapeHtml, getQueryParam, toast } from "./utils.js";

const user = await mountLayout();
if (user && getQueryParam("mode") !== "reset") {
  window.location.href = "/pages/dashboard.html";
}

const formHost = document.getElementById("auth-form-host");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const tabForgot = document.getElementById("tab-forgot");

let mode = getQueryParam("mode") || "login";

function setTab(nextMode) {
  mode = nextMode;
  tabLogin.classList.toggle("is-active", mode === "login");
  tabRegister.classList.toggle("is-active", mode === "register");
  tabForgot.classList.toggle("is-active", mode === "forgot" || mode === "reset");
  render();
}

function render() {
  if (mode === "register") {
    formHost.innerHTML = `
      <form id="register-form">
        <div class="form-group"><label class="form-label" for="reg-name">Display Name</label><input id="reg-name" class="input" required minlength="2" maxlength="60" placeholder="Your gamer tag" /></div>
        <div class="form-group"><label class="form-label" for="reg-email">Email</label><input id="reg-email" type="email" class="input" required placeholder="you@example.com" /></div>
        <div class="form-group"><label class="form-label" for="reg-pass">Password</label><input id="reg-pass" type="password" class="input" required minlength="8" placeholder="At least 8 characters" /></div>
        <div id="auth-error" class="form-error mb-4 hidden"></div>
        <button type="submit" class="btn btn--primary btn--block">Create Account</button>
      </form>`;
    document.getElementById("register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("auth-error");
      errEl.classList.add("hidden");
      try {
        const res = await register(
          document.getElementById("reg-name").value.trim(),
          document.getElementById("reg-email").value.trim(),
          document.getElementById("reg-pass").value
        );
        if (res.requiresEmailVerification) {
          formHost.innerHTML = `<div class="notice notice--info">Account created! Please check your email inbox to verify your address before signing in.</div>`;
        } else {
          toast("Account created. Welcome to TORRENT VAULT!", "success");
          window.location.href = "/pages/dashboard.html";
        }
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });
    return;
  }

  if (mode === "forgot") {
    formHost.innerHTML = `
      <form id="forgot-form">
        <p class="text-sm">Enter your email address to request a password reset.</p>
        <div class="form-group"><label class="form-label" for="fp-email">Email</label><input id="fp-email" type="email" class="input" required placeholder="you@example.com" /></div>
        <div id="auth-msg" class="mb-4"></div>
        <button type="submit" class="btn btn--primary btn--block">Request Reset</button>
      </form>`;
    document.getElementById("forgot-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("auth-msg");
      try {
        const res = await api.post("/auth/forgot-password", { email: document.getElementById("fp-email").value.trim() });
        msg.innerHTML = `<div class="notice notice--success">${escapeHtml(res.message)}${res.devResetToken ? `<div class="mt-2 text-mono text-xs">Local dev reset token: ${escapeHtml(res.devResetToken)}</div>` : ""}</div>`;
      } catch (err) {
        msg.innerHTML = `<div class="notice notice--danger">${escapeHtml(err.message)}</div>`;
      }
    });
    return;
  }

  formHost.innerHTML = `
    <form id="login-form">
      <div class="form-group"><label class="form-label" for="login-email">Email</label><input id="login-email" type="email" class="input" required placeholder="you@example.com" /></div>
      <div class="form-group"><label class="form-label" for="login-pass">Password</label><input id="login-pass" type="password" class="input" required placeholder="Your password" /></div>
      <div id="auth-error" class="form-error mb-4 hidden"></div>
      <button type="submit" class="btn btn--primary btn--block">Sign In</button>
    </form>
    <div class="notice notice--info mt-4 text-xs">
      <div><strong>Local dev demo accounts</strong> (when running without Supabase):<br />
      Admin: <code>admin@torrentvault.local</code> / <code>ChangeMeAdmin!2026</code><br />
      Member: <code>member@torrentvault.local</code> / <code>MemberPass!2026</code></div>
    </div>`;
  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("auth-error");
    errEl.classList.add("hidden");
    try {
      const res = await login(document.getElementById("login-email").value.trim(), document.getElementById("login-pass").value);
      toast(`Welcome back, ${res.user.displayName}.`, "success");
      window.location.href = res.user.role === "admin" ? "/pages/admin.html" : "/pages/dashboard.html";
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  });
}

tabLogin.addEventListener("click", () => setTab("login"));
tabRegister.addEventListener("click", () => setTab("register"));
tabForgot.addEventListener("click", () => setTab("forgot"));
setTab(mode);
