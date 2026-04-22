const API = "http://localhost:8000";
let token = localStorage.getItem("token_notif");
let usuarioId = localStorage.getItem("usuario_id_notif");
let ws = null;
let noLeidas = 0;

function mostrarPantalla(id) {
    document.querySelectorAll(".pantalla").forEach(p => p.classList.remove("activa"));
    document.getElementById(id).classList.add("activa");
}

function guardarSesion(t, id) {
    token = t;
    usuarioId = id;
    localStorage.setItem("token_notif", t);
    localStorage.setItem("usuario_id_notif", id);
}

function cerrarSesion() {
    if (ws) ws.close();
    token = null;
    usuarioId = null;
    localStorage.removeItem("token_notif");
    localStorage.removeItem("usuario_id_notif");
    mostrarPantalla("pantalla-login");
}

// AUTH
async function iniciarSesion() {
    const email = document.getElementById("login-email").value;
    const password = document.getElementById("login-password").value;
    const error = document.getElementById("login-error");

    const formData = new FormData();
    formData.append("username", email);
    formData.append("password", password);

    try {
        const res = await fetch(`${API}/auth/login`, { method: "POST", body: formData });
        const data = await res.json();
        if (res.ok) {
            // Obtener el id del usuario
            const resMe = await fetch(`${API}/auth/me`, {
                headers: { "Authorization": `Bearer ${data.access_token}` }
            });
            const me = await resMe.json();
            guardarSesion(data.access_token, me.id);
            document.getElementById("nav-email").textContent = email;
            mostrarPantalla("pantalla-principal");
            conectarWebSocket();
            cargarNotificaciones();
        } else {
            error.textContent = data.detail || "Credenciales incorrectas";
        }
    } catch (e) {
        error.textContent = "Error de conexión";
    }
}

async function registrarse() {
    const email = document.getElementById("registro-email").value;
    const password = document.getElementById("registro-password").value;
    const error = document.getElementById("registro-error");
    const exito = document.getElementById("registro-exito");

    try {
        const res = await fetch(`${API}/auth/registro`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (res.ok) {
            exito.textContent = "Cuenta creada. Redirigiendo...";
            error.textContent = "";
            setTimeout(() => mostrarPantalla("pantalla-login"), 1500);
        } else {
            error.textContent = data.detail || "Error al registrarse";
        }
    } catch (e) {
        error.textContent = "Error de conexión";
    }
}

// WEBSOCKET
function conectarWebSocket() {
    if (!usuarioId) return;
    const wsUrl = `ws://localhost:8000/ws/${usuarioId}`;
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        document.getElementById("ws-status").textContent = "● Conectado";
        document.getElementById("ws-status").className = "ws-status conectado";
    };

    ws.onmessage = (event) => {
        const notif = JSON.parse(event.data);
        agregarAlFeed(notif);
        noLeidas++;
        actualizarBadge();
    };

    ws.onclose = () => {
        document.getElementById("ws-status").textContent = "● Desconectado";
        document.getElementById("ws-status").className = "ws-status desconectado";
        setTimeout(conectarWebSocket, 3000);
    };
}

function agregarAlFeed(notif) {
    const feed = document.getElementById("feed-live");
    const empty = feed.querySelector(".feed-empty");
    if (empty) empty.remove();

    const item = document.createElement("div");
    item.className = "feed-item";
    item.innerHTML = `
        <div class="feed-titulo">${notif.titulo}</div>
        <div class="feed-mensaje">${notif.mensaje}</div>
        <div class="feed-hora">${new Date().toLocaleTimeString("es-CO")}</div>
    `;
    feed.insertBefore(item, feed.firstChild);
}

function actualizarBadge() {
    const badge = document.getElementById("badge");
    if (noLeidas > 0) {
        badge.style.display = "inline";
        badge.textContent = noLeidas;
    } else {
        badge.style.display = "none";
    }
}

// NOTIFICACIONES
async function cargarNotificaciones() {
    const lista = document.getElementById("lista-notificaciones");

    try {
        const res = await fetch(`${API}/notificaciones/`, {
            headers: { "Authorization": `Bearer ${token}` }
        });
        const notifs = await res.json();

        if (notifs.length === 0) {
            lista.innerHTML = "<p style='color:#444;font-size:13px;text-align:center;padding:20px'>Sin notificaciones</p>";
            return;
        }

        noLeidas = notifs.filter(n => !n.leida).length;
        actualizarBadge();

        lista.innerHTML = notifs.reverse().map(n => `
            <div class="notif-card ${!n.leida ? 'no-leida' : ''}" onclick="marcarLeida(${n.id}, this)">
                <div class="titulo">${n.titulo}</div>
                <div class="mensaje-texto">${n.mensaje}</div>
                <div class="meta">
                    <span>${new Date(n.creada_en).toLocaleString("es-CO")}</span>
                    <span>${n.leida ? "✓ Leída" : "● Nueva"}</span>
                </div>
            </div>
        `).join("");

    } catch (e) {
        lista.innerHTML = "<p style='color:#ff6b6b;font-size:13px'>Error cargando notificaciones</p>";
    }
}

async function marcarLeida(id, el) {
    try {
        const res = await fetch(`${API}/notificaciones/${id}/leer`, {
            method: "PATCH",
            headers: { "Authorization": `Bearer ${token}` }
        });
        if (res.ok) {
            el.classList.remove("no-leida");
            el.querySelector(".meta span:last-child").textContent = "✓ Leída";
            noLeidas = Math.max(0, noLeidas - 1);
            actualizarBadge();
        }
    } catch (e) { }
}

async function enviarNotificacion() {
    const usuario_id = parseInt(document.getElementById("notif-usuario").value);
    const titulo = document.getElementById("notif-titulo").value;
    const mensaje = document.getElementById("notif-mensaje").value;
    const resultado = document.getElementById("notif-resultado");

    if (!titulo || !mensaje || !usuario_id) {
        resultado.style.color = "#ff6b6b";
        resultado.textContent = "Completa todos los campos";
        return;
    }

    try {
        const res = await fetch(`${API}/notificaciones/`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ titulo, mensaje, usuario_id })
        });
        const data = await res.json();
        if (res.ok) {
            resultado.style.color = "#6bffb8";
            resultado.textContent = "Notificación enviada";
            document.getElementById("notif-titulo").value = "";
            document.getElementById("notif-mensaje").value = "";
            if (usuario_id == usuarioId) cargarNotificaciones();
        } else {
            resultado.style.color = "#ff6b6b";
            resultado.textContent = data.detail || "Error al enviar";
        }
    } catch (e) {
        resultado.style.color = "#ff6b6b";
        resultado.textContent = "Error de conexión";
    }
}

// INICIO
if (token && usuarioId) {
    mostrarPantalla("pantalla-principal");
    conectarWebSocket();
    cargarNotificaciones();
} else {
    mostrarPantalla("pantalla-login");
}