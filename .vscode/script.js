// ===============================
// SISTEMA DE RESERVA DE SALAS
// ===============================

const salas = [
    "Sala 01",
    "Sala 02",
    "Sala 03",
    "Sala 04",
    "Sala 05",
    "Sala 06",
    "Sala 07",
    "Sala 08",
    "Sala 09",
    "Sala 10",
    "Sala 11",
    "Sala 12",
    "Sala 13",
    "Sala 14",
    "Sala 15",
    "Sala 16",
    "Sala 17",
    "Sala 18",
    "Sala 19",
    "Sala 20",
    "Laboratório de Informática"
];

const horarios = [
    "07:00 - 08:00",
    "08:00 - 09:00",
    "09:00 - 10:00",
    "10:00 - 11:00",
    "11:00 - 12:00",
    "13:00 - 14:00",
    "14:00 - 15:00",
    "15:00 - 16:00",
    "16:00 - 17:00"
];

// Recupera reservas salvas
let reservas = JSON.parse(localStorage.getItem("reservas")) || [];

// Elementos
const form = document.querySelector(".reservation-form");
const selectSala = document.querySelector("select");
const inputs = document.querySelectorAll("input");
const selects = document.querySelectorAll("select");

const dataInput = inputs[0];
const horarioSelect = selects[1];
const responsavelInput = inputs[1];
const finalidadeInput = document.querySelector("textarea");


// ===============================
// CONFIGURAÇÃO INICIAL
// ===============================

function configurarSistema() {

    // Define data mínima como hoje
    const hoje = new Date().toISOString().split("T")[0];
    dataInput.min = hoje;

    atualizarDashboard();
    atualizarSalas();

    criarListaReservas();
}


// ===============================
// FAZER RESERVA
// ===============================

form.querySelector(".reserve-button").addEventListener("click", fazerReserva);

function fazerReserva(event) {

    event.preventDefault();

    const sala = selectSala.value;
    const data = dataInput.value;
    const horario = horarioSelect.value;
    const responsavel = responsavelInput.value.trim();
    const finalidade = finalidadeInput.value.trim();

    // Validação
    if (
        sala === "Selecione uma sala" ||
        !data ||
        horario === "Selecione o horário" ||
        !responsavel ||
        !finalidade
    ) {

        alert("Preencha todos os campos da reserva.");
        return;
    }

    // Verifica conflito
    const conflito = reservas.some(reserva =>
        reserva.sala === sala &&
        reserva.data === data &&
        reserva.horario === horario
    );

    if (conflito) {

        alert(
            "Esta sala já está reservada para este horário.\n\n" +
            "Escolha outro horário ou outra sala."
        );

        return;
    }

    // Nova reserva
    const novaReserva = {
        id: Date.now(),
        sala,
        data,
        horario,
        responsavel,
        finalidade
    };

    reservas.push(novaReserva);

    salvarReservas();

    alert("Reserva realizada com sucesso!");

    // Limpa formulário
    form.reset();

    atualizarDashboard();
    atualizarSalas();
    criarListaReservas();
}


// ===============================
// SALVAR NO NAVEGADOR
// ===============================

function salvarReservas() {

    localStorage.setItem(
        "reservas",
        JSON.stringify(reservas)
    );
}


// ===============================
// DASHBOARD
// ===============================

function atualizarDashboard() {

    const cards = document.querySelectorAll(".card");

    if (!cards.length) return;

    // Total de salas
    cards[0].querySelector("strong").textContent = salas.length;

    // Salas reservadas hoje
    const hoje = new Date().toISOString().split("T")[0];

    const reservasHoje = reservas.filter(
        reserva => reserva.data === hoje
    );

    cards[2].querySelector("strong").textContent =
        reservasHoje.length;

    // Salas disponíveis hoje
    const salasReservadasHoje = new Set(
        reservasHoje.map(reserva => reserva.sala)
    );

    const disponiveis =
        salas.length - salasReservadasHoje.size;

    cards[1].querySelector("strong").textContent =
        disponiveis;

    // Laboratórios
    cards[3].querySelector("strong").textContent = "02";
}


// ===============================
// ATUALIZAR SALAS
// ===============================

function atualizarSalas() {

    const rooms = document.querySelectorAll(".room");

    const hoje = new Date().toISOString().split("T")[0];

    rooms.forEach(room => {

        const nomeSala =
            room.querySelector("h3").textContent;

        const status =
            room.querySelector(".status");

        const reservada = reservas.some(reserva =>
            reserva.sala === nomeSala &&
            reserva.data === hoje
        );

        if (reservada) {

            room.classList.remove("available");
            room.classList.add("reserved");

            status.textContent = "Reservada";

        } else {

            room.classList.remove("reserved");
            room.classList.add("available");

            status.textContent = "Disponível";
        }
    });
}


// ===============================
// LISTA DE RESERVAS
// ===============================

function criarListaReservas() {

    // Procura seção existente
    let section =
        document.querySelector(".reservas-realizadas");

    // Se não existir, cria
    if (!section) {

        section = document.createElement("section");

        section.className = "reservation-area reservas-realizadas";

        section.innerHTML = `
            <div class="section-header">
                <div>
                    <h2>Reservas realizadas</h2>
                    <p>Gerencie as reservas cadastradas no sistema.</p>
                </div>
            </div>

            <div class="lista-reservas"></div>
        `;

        const footer = document.querySelector("footer");

        document.querySelector(".main")
            .insertBefore(section, footer);
    }

    const lista =
        section.querySelector(".lista-reservas");

    lista.innerHTML = "";

    if (reservas.length === 0) {

        lista.innerHTML = `
            <div class="sem-reservas">
                <div>📅</div>
                <h3>Nenhuma reserva encontrada</h3>
                <p>As reservas realizadas aparecerão aqui.</p>
            </div>
        `;

        return;
    }

    // Ordena por data
    const reservasOrdenadas = [...reservas].sort(
        (a, b) => a.data.localeCompare(b.data)
    );

    reservasOrdenadas.forEach(reserva => {

        const item = document.createElement("div");

        item.className = "reserva-item";

        item.innerHTML = `
            <div class="reserva-info">

                <div class="reserva-icon">
                    📅
                </div>

                <div>
                    <h3>${reserva.sala}</h3>

                    <p>
                        📅 ${formatarData(reserva.data)}
                        &nbsp; • &nbsp;
                        🕐 ${reserva.horario}
                    </p>

                    <p>
                        👤 ${reserva.responsavel}
                    </p>

                    <small>
                        ${reserva.finalidade}
                    </small>
                </div>

            </div>

            <button
                class="cancelar"
                onclick="cancelarReserva(${reserva.id})">
                Cancelar
            </button>
        `;

        lista.appendChild(item);
    });
}


// ===============================
// CANCELAR RESERVA
// ===============================

function cancelarReserva(id) {

    const confirmar = confirm(
        "Tem certeza que deseja cancelar esta reserva?"
    );

    if (!confirmar) return;

    reservas = reservas.filter(
        reserva => reserva.id !== id
    );

    salvarReservas();

    atualizarDashboard();
    atualizarSalas();
    criarListaReservas();

    alert("Reserva cancelada.");
}


// ===============================
// FORMATAR DATA
// ===============================

function formatarData(data) {

    const partes = data.split("-");

    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}


// ===============================
// MENU
// ===============================

const links = document.querySelectorAll("nav a");

links.forEach(link => {

    link.addEventListener("click", function(event) {

        event.preventDefault();

        links.forEach(item =>
            item.classList.remove("active")
        );

        this.classList.add("active");
    });
});


// ===============================
// INICIAR SISTEMA
// ===============================

configurarSistema();