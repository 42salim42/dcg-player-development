// DCG Player Development
// Speelstersbeheer

let availableTeams = [];
const playerTeamRoles = new Map();
const playerTeamRoleLabels = Object.freeze({
    owner: 'Teameigenaar',
    head_coach: 'Hoofdtrainer',
    assistant_coach: 'Assistent-trainer'
});

async function fetchPlayerTeamRole(teamId) {
    try {
        const { data, error } = await supabaseClient.rpc(
            'get_my_team_role', { p_team_id: teamId }
        );
        if (error) throw error;
        return typeof data === 'string' &&
            Object.prototype.hasOwnProperty.call(playerTeamRoleLabels, data)
            ? data : null;
    } catch (error) {
        console.error('Teamrol ophalen mislukt:', error?.code || 'onbekend');
        return null;
    }
}

function canManagePlayerTeam(teamId) {
    const role = playerTeamRoles.get(teamId);
    return role === 'owner' || role === 'head_coach';
}

function manageablePlayerTeams() {
    return availableTeams.filter(team => canManagePlayerTeam(team.id));
}

function canAddPlayerForFilter() {
    const selected = document.getElementById('teamFilter').value;
    return selected ? canManagePlayerTeam(selected) : manageablePlayerTeams().length > 0;
}

function refreshPlayerAddAction() {
    const canAdd = canAddPlayerForFilter();
    const button = document.getElementById('addPlayerButton');
    button.hidden = !canAdd;
    button.disabled = !canAdd;

    const description = document.getElementById('playersPageDescription');
    description.textContent = canAdd
        ? 'Bekijk speelsters en beheer de profielen van teams waarvoor je bevoegd bent.'
        : 'Bekijk de speelsters van jouw teams.';
    window.DCGPlayerImport?.sync();
}
const teamPageParams = new URLSearchParams(window.location.search);
const requestedTeamId = teamPageParams.get("team");


// Teams ophalen uit Supabase
async function loadPlayerTeams() {

    const teamFilter =
        document.getElementById('teamFilter');

    const playerTeam =
        document.getElementById('playerTeam');

    const addPlayerButton =
        document.getElementById('addPlayerButton');

    addPlayerButton.disabled = true;
    addPlayerButton.hidden = true;
    availableTeams = [];
    playerTeamRoles.clear();

    try {

        const { data, error } = await supabaseClient
            .from('teams')
            .select('id, name, season')
            .order('name', { ascending: true });

        if (error) {
            throw error;
        }

        availableTeams = data || [];

        // Leesrechten volgen RLS; beheerrechten volgen de actuele rol per team.
        const roles = await Promise.all(
            availableTeams.map(team => fetchPlayerTeamRole(team.id))
        );
        availableTeams.forEach((team, i) => playerTeamRoles.set(team.id, roles[i]));
        if (roles.some(role => role === null)) {
            showMessage('Niet alle teamrollen konden worden vastgesteld. Toevoegen blijft voor die teams geblokkeerd.', 'warning');
        }

        // Keuzelijsten leegmaken
        teamFilter.replaceChildren(
            new Option('Alle teams', '')
        );

        playerTeam.replaceChildren(
            new Option('Selecteer een team', '')
        );

        // Filter: alle toegankelijke teams. Formulier: uitsluitend beheerbare teams.
        availableTeams.forEach(team => {
            const roleLabel = playerTeamRoleLabels[playerTeamRoles.get(team.id)] || 'Rol niet beschikbaar';
            const label = `${team.name} - ${team.season || '-'} · ${roleLabel}`;
            teamFilter.add(new Option(label, team.id));

            if (canManagePlayerTeam(team.id)) {
                playerTeam.add(new Option(label, team.id));
            }
        });

        if (availableTeams.length === 0) {

            showMessage(
                'Je hebt nog geen toegankelijk team. Maak een eigen team aan of laat je koppelen aan een team.',
                'warning'
            );

            teamFilter.disabled = true;
            refreshPlayerAddAction();

            return;

        }

        // Bij één team automatisch selecteren
        if (availableTeams.length === 1) {

            teamFilter.value = availableTeams[0].id;

        }

        const editableTeams = manageablePlayerTeams();
        playerTeam.value = editableTeams.length === 1 ? editableTeams[0].id : '';

        teamFilter.disabled = false;

        refreshPlayerAddAction();

    } catch (error) {

        availableTeams = [];
        playerTeamRoles.clear();
        teamFilter.disabled = true;
        teamFilter.replaceChildren(new Option('Alle teams', ''));
        playerTeam.replaceChildren(new Option('Selecteer een team', ''));
        refreshPlayerAddAction();
        console.error(
            'Teams ophalen mislukt:',
            error
        );

        showMessage(
            'De teams konden niet worden opgehaald.',
            'danger'
        );

    }

}


// Formulier initialiseren
function initializePlayerForm() {

    const modalElement =
        document.getElementById('addPlayerModal');

    const form =
        document.getElementById('addPlayerForm');

    modalElement.addEventListener('show.bs.modal', event => {

        if (!canAddPlayerForFilter()) {
            event.preventDefault();
            showMessage('Je hebt geen rechten om hier een speelster toe te voegen.', 'warning');
            return;
        }

        form.reset();

        document.getElementById('addPlayerMessage')
            .replaceChildren();

        const selectedTeam =
            document.getElementById('teamFilter').value;

        const playerTeam =
            document.getElementById('playerTeam');

        const editableTeams = manageablePlayerTeams();
        playerTeam.value = canManagePlayerTeam(selectedTeam)
            ? selectedTeam : editableTeams.length === 1 ? editableTeams[0].id : '';
        document.getElementById('savePlayerButton').disabled = false;

        // Geboortedatum mag niet in de toekomst liggen
        const today = new Date();

        const year = today.getFullYear();

        const month = String(
            today.getMonth() + 1
        ).padStart(2, '0');

        const day = String(
            today.getDate()
        ).padStart(2, '0');

        document.getElementById('playerBirthDate').max =
            `${year}-${month}-${day}`;

    });

    modalElement.addEventListener('shown.bs.modal', () => {

        document.getElementById('playerFirstName')
            .focus();

    });

}

// Speelster opslaan in Supabase
function initializePlayerSave() {

    const form =
        document.getElementById('addPlayerForm');

    const saveButton =
        document.getElementById('savePlayerButton');

    const messageContainer =
        document.getElementById('addPlayerMessage');

    const modalElement =
        document.getElementById('addPlayerModal');

    const modal =
        bootstrap.Modal.getOrCreateInstance(modalElement);

    let saving = false;


    // Formuliermelding tonen
    function showPlayerMessage(message, type = 'danger') {

        const alert = document.createElement('div');

        alert.className = `alert alert-${type}`;

        alert.textContent = message;

        messageContainer.replaceChildren(alert);

    }


    // Activeren gebeurt uitsluitend bij een toegestaan formulier.
    saveButton.disabled = true;


    // Sluiten tijdens opslaan voorkomen
    modalElement.addEventListener('hide.bs.modal', event => {

        if (saving) {
            event.preventDefault();
        }

    });


    // Formulier verwerken
    form.addEventListener('submit', async event => {

        event.preventDefault();

        if (saving) {
            return;
        }

        messageContainer.replaceChildren();


        // Invoervelden uitlezen
        const teamId =
            document.getElementById('playerTeam').value;

        const firstName =
            document.getElementById('playerFirstName')
                .value.trim();

        const lastName =
            document.getElementById('playerLastName')
                .value.trim();

        const birthDate =
            document.getElementById('playerBirthDate').value;

        const shirtNumber =
            document.getElementById('playerShirtNumber').value;

        const position =
            document.getElementById('playerPosition').value;

        const preferredFoot =
            document.getElementById('playerPreferredFoot').value;

        const playerRole =
            document.getElementById('playerRole').value;

        const active =
            document.getElementById('playerActive').checked;


        // Verplichte velden controleren
        if (!teamId || !firstName) {

            showPlayerMessage(
                'Selecteer een team en vul de voornaam in.'
            );

            return;

        }


        // Controleer ook een handmatig aangepaste selectiewaarde.
        if (!canAddPlayerForFilter() || !canManagePlayerTeam(teamId)) {

            showPlayerMessage(
                'Je hebt geen rechten om een speelster aan dit team toe te voegen.'
            );

            return;

        }


        // Naam controleren
        if (firstName.length > 100 || lastName.length > 100) {

            showPlayerMessage(
                'Een naam mag maximaal 100 tekens bevatten.'
            );

            return;

        }


        // Geboortedatum controleren
        const maxBirthDate =
            document.getElementById('playerBirthDate').max;

        if (birthDate && birthDate > maxBirthDate) {

            showPlayerMessage(
                'De geboortedatum mag niet in de toekomst liggen.'
            );

            return;

        }


        // Rugnummer controleren
        if (
            shirtNumber !== '' &&
            (
                !Number.isInteger(Number(shirtNumber)) ||
                Number(shirtNumber) < 1 ||
                Number(shirtNumber) > 99
            )
        ) {

            showPlayerMessage(
                'Het rugnummer moet tussen 1 en 99 liggen.'
            );

            return;

        }


        // Spelersgegevens voorbereiden
        const playerData = {

            team_id: teamId,

            first_name: firstName,

            last_name: lastName || null,

            birth_date: birthDate || null,

            shirt_number:
                shirtNumber === ''
                    ? null
                    : Number(shirtNumber),

            position: position || null,

            preferred_foot: preferredFoot || null,

            player_role: playerRole || null,

            active: active

        };


        // Opslaan starten
        saving = true;

        saveButton.disabled = true;

        saveButton.innerHTML = `
            <span class="spinner-border
                         spinner-border-sm me-2"></span>
            Opslaan...
        `;


        try {

            // Hercontrole bij opslaan; de database past daarnaast zelf RLS toe.
            const freshRole = await fetchPlayerTeamRole(teamId);
            playerTeamRoles.set(teamId, freshRole);
            if (!canManagePlayerTeam(teamId)) {
                const teamSelect = document.getElementById('playerTeam');
                for (const option of Array.from(teamSelect.options)) {
                    if (option.value === teamId) option.remove();
                }
                refreshPlayerAddAction();
                showPlayerMessage('Je hebt niet langer rechten om speelsters aan dit team toe te voegen.');
                return;
            }

            const { error } = await supabaseClient
                .from('players')
                .insert(playerData);

            if (error) {
                throw error;
            }


            // Formulier sluiten
            saving = false;

            modal.hide();

            form.reset();

            // Speelstersoverzicht vernieuwen
            await loadPlayers();
            // Succesmelding tonen
            showMessage(
                `${firstName} ${lastName}`.trim() +
                ' is succesvol toegevoegd.',
                'success'
            );


        } catch (error) {

            console.error(
                'Speelster opslaan mislukt:',
                error
            );

            if (error.code === '42501') {

                showPlayerMessage(
                    'Je hebt geen rechten om deze speelster toe te voegen.'
                );

            } else if (error.code === '23514') {

                showPlayerMessage(
                    'Een of meerdere spelersgegevens zijn ongeldig.'
                );

            } else {

                showPlayerMessage(
                    'De speelster kon niet worden opgeslagen. ' +
                    'Probeer het opnieuw.'
                );

            }

        } finally {

            saving = false;
            saveButton.disabled = !canAddPlayerForFilter();
            saveButton.innerHTML = `
                <i class="bi bi-floppy me-1"></i>
                Speelster opslaan
            `;

        }

    });

}
// Opgehaalde speelsters
let availablePlayers = [];


// Speelsters ophalen uit Supabase
async function loadPlayers() {

    const container =
        document.getElementById('playersContainer');

    container.innerHTML = `
        <div class="text-center py-5">

            <div class="spinner-border text-dcg"
                 role="status">
            </div>

            <p class="mt-3">
                Speelsters worden opgehaald...
            </p>

        </div>
    `;

    try {

        const { data, error } = await supabaseClient
            .from('players')
            .select(`
                id,
                team_id,
                first_name,
                last_name,
                position,
                shirt_number,
                preferred_foot,
                player_role,
                active,
                teams (
                    name,
                    season
                ),
                evaluations (count),
                development_goals (count)
            `)
            .order('first_name', { ascending: true })
            .order('last_name', { ascending: true });

        if (error) {
            throw error;
        }

        availablePlayers = data || [];

        applyPlayerFilters();

    } catch (error) {

        console.error(
            'Speelsters ophalen mislukt:',
            error
        );

        container.innerHTML = `
            <div class="alert alert-danger">
                De speelsters konden niet worden opgehaald.
            </div>
        `;

    }

}


// Spelerskaarten weergeven
function renderPlayers(players) {

    const container =
        document.getElementById('playersContainer');

    container.replaceChildren();


    // Geen speelsters beschikbaar
    if (players.length === 0) {

        container.innerHTML = `
            <div class="dcg-card text-center py-5">

                <i class="bi bi-people text-dcg"
                   style="font-size: 45px;">
                </i>

                <h5 class="mt-3">
                    Geen speelsters gevonden
                </h5>

                <p class="text-muted mb-0">
                    ${canAddPlayerForFilter()
                        ? 'Pas de filters aan of voeg een speelster toe.'
                        : 'Pas de filters aan om andere speelsters te bekijken.'}
                </p>

            </div>
        `;

        return;

    }


    // Aantal speelsters tonen
    const counter = document.createElement('p');

    counter.className = 'text-muted mb-3';

    counter.textContent =
        players.length === 1
            ? '1 speelster'
            : `${players.length} speelsters`;

    container.appendChild(counter);


    // Raster voor spelerskaarten
    const grid = document.createElement('div');

    grid.className = 'row g-3';


    players.forEach(player => {

        const column = document.createElement('div');

        column.className =
            'col-12 col-md-6 col-xl-4';

        column.innerHTML = `

            <div class="h-100 p-4"
                 style="background: #1e1e28;
                        color: #ffffff;
                        border: 1px solid #30303c;
                        border-radius: 16px;">

                <div class="d-flex align-items-center gap-3">

                    <div class="player-initials
                                rounded-circle
                                d-flex
                                align-items-center
                                justify-content-center"
                         style="width: 58px;
                                height: 58px;
                                flex-shrink: 0;
                                background: #442039;
                                color: #ec4899;
                                font-size: 22px;
                                font-weight: bold;">
                    </div>

                    <div class="flex-grow-1"
                         style="min-width: 0;">

                        <h5 class="player-name mb-1"
                            style="overflow-wrap: anywhere;">
                        </h5>

                        <div class="player-team small"
                             style="color: #a1a1b0;">
                        </div>

                        <div class="player-status small mt-1">
                        </div>

                    </div>

                    <div class="player-number"
                         style="color: #ec4899;
                                font-size: 26px;
                                font-weight: bold;">
                    </div>

                </div>

                <hr>

                <div class="d-flex justify-content-between mb-2">

                    <span style="color: #a1a1b0;">
                        Positie
                    </span>

                    <span class="player-position"></span>

                </div>

                <div class="d-flex justify-content-between mb-2">

                    <span style="color: #a1a1b0;">
                        Voorkeursbeen
                    </span>

                    <span class="player-foot"></span>

                </div>

                <div class="d-flex justify-content-between">

                    <span style="color: #a1a1b0;">
                        Spelersrol
                    </span>

                    <span class="player-role"></span>

                </div>

                <hr>

                <div class="row text-center">

                    <div class="col-6">

                        <div class="player-evaluations"
                             style="font-size: 26px;
                                    font-weight: bold;">
                        </div>

                        <small style="color: #a1a1b0;">
                            Evaluaties
                        </small>

                    </div>

                    <div class="col-6">

                        <div class="player-goals"
                             style="font-size: 26px;
                                    font-weight: bold;">
                        </div>

                        <small style="color: #a1a1b0;">
                            Ontwikkeldoelen
                        </small>

                    </div>

                </div>

                <a class="btn btn-dcg w-100 mt-4 player-profile-link">
                    Profiel bekijken
                    <i class="bi bi-arrow-right ms-1"></i>
                </a>

            </div>
        `;


        // Naam en initialen
        const fullName = [
            player.first_name,
            player.last_name
        ].filter(Boolean).join(' ');

        const initials = (
            (player.first_name?.charAt(0) || '') +
            (player.last_name?.charAt(0) || '')
        ).toUpperCase();

        column.querySelector('.player-initials')
            .textContent = initials;

        column.querySelector('.player-name')
            .textContent = fullName;

        column.querySelector('.player-team')
            .textContent = player.teams?.name || '-';


        // Actieve status
        const status =
            column.querySelector('.player-status');

        status.textContent =
            player.active ? '● Actief' : '● Inactief';

        status.style.color =
            player.active ? '#86efac' : '#fbbf24';


        // Voetbalgegevens
        column.querySelector('.player-number')
            .textContent =
                player.shirt_number !== null
                    ? '#' + player.shirt_number
                    : '-';

        column.querySelector('.player-position')
            .textContent = player.position || '-';

        column.querySelector('.player-foot')
            .textContent = player.preferred_foot || '-';

        column.querySelector('.player-role')
            .textContent = player.player_role || '-';


        // Statistieken
        column.querySelector('.player-evaluations')
            .textContent =
                player.evaluations?.[0]?.count ?? 0;

        column.querySelector('.player-goals')
            .textContent =
                player.development_goals?.[0]?.count ?? 0;

        // Profielknop koppelen aan de speelster
        const profileLink = column.querySelector('.player-profile-link');
        profileLink.href = 'speler.html?id=' + encodeURIComponent(player.id);

        grid.appendChild(column);
    });

    container.appendChild(grid);
}

// Speelsters zoeken en filteren
function applyPlayerFilters() {

    refreshPlayerAddAction();

    const teamId =
        document.getElementById('teamFilter').value;

    const search =
        document.getElementById('searchPlayer')
            .value.trim().toLowerCase();

    const position =
        document.getElementById('positionFilter').value;

    const status =
        document.getElementById('statusFilter').value;

    const filteredPlayers = availablePlayers.filter(player => {

        const fullName = [
            player.first_name,
            player.last_name
        ].filter(Boolean).join(' ').toLowerCase();

        const matchesTeam =
            !teamId || player.team_id === teamId;

        const matchesSearch =
            !search || fullName.includes(search);

        const matchesPosition =
            !position || player.position === position;

        const matchesStatus =
            !status ||
            (status === 'active' && player.active === true) ||
            (status === 'inactive' && player.active === false);

        return (
            matchesTeam &&
            matchesSearch &&
            matchesPosition &&
            matchesStatus
        );

    });

    renderPlayers(filteredPlayers);

}


// Filters initialiseren
function initializePlayerFilters() {

    const teamFilter =
        document.getElementById('teamFilter');

    const searchPlayer =
        document.getElementById('searchPlayer');

    const positionFilter =
        document.getElementById('positionFilter');

    const statusFilter =
        document.getElementById('statusFilter');

    const resetButton =
        document.getElementById('resetFiltersButton');


    // Velden activeren
    searchPlayer.disabled = false;
    positionFilter.disabled = false;
    statusFilter.disabled = false;
    resetButton.disabled = false;


    // Direct filteren bij wijzigingen
    teamFilter.addEventListener(
        'change', applyPlayerFilters
    );

    searchPlayer.addEventListener(
        'input', applyPlayerFilters
    );

    positionFilter.addEventListener(
        'change', applyPlayerFilters
    );

    statusFilter.addEventListener(
        'change', applyPlayerFilters
    );


    // Alle filters wissen
    resetButton.addEventListener('click', () => {

        teamFilter.value = '';
        searchPlayer.value = '';
        positionFilter.value = '';
        statusFilter.value = '';

        applyPlayerFilters();

    });

}
// Speelsterspagina initialiseren
document.addEventListener('DOMContentLoaded', async () => {

    document.getElementById('addPlayerButton')
        .disabled = true;

    try {

        const user = await requireAuth();

        if (!user) {
            return;
        }

initializePlayerForm();

initializePlayerSave();

await loadPlayerTeams();

const requestedTeam = availableTeams.find(team => team.id === requestedTeamId);
if (requestedTeam) {
    document.getElementById('teamFilter').value = requestedTeam.id;
    document.getElementById('playerTeam').value =
        canManagePlayerTeam(requestedTeam.id) ? requestedTeam.id : '';
    const backLink = document.querySelector('main > a[href="index.html"]');
    if (backLink) {
        backLink.href = 'team.html?id=' + encodeURIComponent(requestedTeam.id);
        backLink.textContent = '← Terug naar team';
    }
}

initializePlayerFilters();
await loadPlayers();

if (requestedTeam && teamPageParams.get('add') === '1') {
    const url = new URL(window.location.href);
    url.searchParams.delete('add');
    window.history.replaceState(null, '', url.href);
    if (canManagePlayerTeam(requestedTeam.id)) {
        bootstrap.Modal.getOrCreateInstance(document.getElementById('addPlayerModal')).show();
    } else {
        showMessage('Je hebt geen rechten om aan dit team een speelster toe te voegen.', 'warning');
    }
} else if (requestedTeamId && !requestedTeam) {
    showMessage('Het geselecteerde team is niet beschikbaar.', 'warning');
}

    } catch (error) {

        console.error(
            'Speelsterspagina initialiseren mislukt:',
            error
        );

        showMessage(
            'De speelsterspagina kon niet volledig worden geladen.',
            'danger'
        );

    }

});
