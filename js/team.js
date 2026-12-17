// DCG Player Development
// Teamdetailpagina

let currentTeam = null;
let currentTeamRole = null;

const teamDetailRoles = Object.freeze({
    owner: { label: 'Teameigenaar', badge: 'text-bg-success' },
    head_coach: { label: 'Hoofdtrainer', badge: 'text-bg-primary' },
    assistant_coach: { label: 'Assistent-trainer', badge: 'text-bg-secondary' }
});

function canManageTeamContent() {
    return currentTeamRole === 'owner' || currentTeamRole === 'head_coach';
}

function isCurrentTeamOwner(user) {
    return currentTeamRole === 'owner' &&
        currentTeam?.trainer_id === user.id;
}

// RLS bepaalt welke teams de trainer mag ophalen. De RPC bepaalt diens rol.
async function loadTeamRole(teamId) {
    const { data, error } = await supabaseClient.rpc(
        'get_my_team_role',
        { p_team_id: teamId }
    );

    if (error) throw error;

    if (typeof data !== 'string' ||
        !Object.prototype.hasOwnProperty.call(teamDetailRoles, data)) {
        throw new Error('Geen geldige teamrol.');
    }

    return data;
}

function enableTeamLink(id, url) {
    const link = document.getElementById(id);
    link.href = url;
    link.removeAttribute('aria-disabled');
    link.classList.remove('menu-disabled');
    return link;
}

function resetTeamAccess() {
    currentTeamRole = null;
    currentTeam = null;

    document.getElementById('teamPageContent').hidden = true;
    document.getElementById('teamOwnerActions').hidden = true;
    for (const id of [
        'editTeamButton', 'deleteTeamButton', 'addPlayerButton',
        'addTeamCriterionButton', 'addTeamBlockButton'
    ]) {
        const button = document.getElementById(id);
        button.disabled = true;
        if (button.hasAttribute('data-team-manage-only')) button.hidden = true;
    }

    for (const id of [
        'managePlayersLink', 'manageCriteriaLink', 'manageBlocksLink',
        'manageEvaluationsLink', 'allTeamCriteriaLink', 'allTeamBlocksLink',
        'teamTrainerManagementLink'
    ]) {
        const link = document.getElementById(id);
        link.removeAttribute('href');
        link.setAttribute('aria-disabled', 'true');
        link.classList.add('menu-disabled');
    }

    document.getElementById('newTeamEvaluationLink')?.remove();
}

// Team-ID ophalen uit de URL
function getTeamId() {

    const params = new URLSearchParams(window.location.search);

    return params.get('id');

}

// Teamgegevens ophalen
async function loadTeamDetails(teamId) {

    const { data: team, error } = await supabaseClient
        .from('teams')
        .select('id, name, season, trainer_id')
        .eq('id', teamId)
        .maybeSingle();

    if (error) {
        throw error;
    }

    if (!team) {
        throw new Error('Team niet gevonden of geen toegang.');
    }

    const role = await loadTeamRole(team.id);

    currentTeam = team;
    currentTeamRole = role;

    const roleBadge = document.getElementById('teamRoleBadge');
    roleBadge.className = 'badge mt-2 ' + teamDetailRoles[role].badge;
    roleBadge.textContent = teamDetailRoles[role].label;

    document.getElementById('teamName').textContent =
        team.name;

    document.getElementById('teamSeason').textContent =
        'Seizoen ' + (team.season || '-');

    document.title =
        team.name + ' | DCG Player Development';

    const playersLink = enableTeamLink(
        'managePlayersLink',
        'spelers.html?team=' + encodeURIComponent(team.id)
    );
    playersLink.querySelector('.fw-bold').textContent =
        canManageTeamContent() ? 'Speelsters beheren' : 'Speelsters bekijken';
    playersLink.querySelector('.stat-label').textContent =
        canManageTeamContent() ? 'Beheer spelersprofielen.' : 'Bekijk spelersprofielen.';

    const evaluationsLink = enableTeamLink(
        'manageEvaluationsLink',
        'evaluaties.html?team=' + encodeURIComponent(team.id)
    );
    const description = evaluationsLink.querySelector('.stat-label');
    if (description) description.textContent = 'Bekijk evaluaties van dit team.';
    const newLink = document.createElement('a');
    newLink.id = 'newTeamEvaluationLink';
    newLink.className = 'btn btn-dcg w-100 mt-2';
    newLink.textContent = 'Nieuwe evaluatie';
    newLink.href = 'evaluatie.html?team=' + encodeURIComponent(team.id);
    // Reserveer ruimte voor beide links binnen dezelfde Bootstrap-kolom.
    const evaluationColumn = evaluationsLink.parentElement;
    evaluationColumn.classList.add('d-flex', 'flex-column');
    evaluationsLink.style.height = 'auto';
    evaluationsLink.style.flex = '1 1 auto';
    newLink.style.flexShrink = '0';
    newLink.classList.add('text-wrap');
    document.getElementById(newLink.id)?.remove();
    evaluationsLink.after(newLink);

}

// Aantal teamrecords ophalen
async function getTeamRecordCount(table, teamId) {

    const { count, error } = await supabaseClient
        .from(table)
        .select('id', {
            count: 'exact',
            head: true
        })
        .eq('team_id', teamId);

    if (error) {
        throw error;
    }

    return count ?? 0;

}

// Aantal evaluaties binnen het team ophalen
async function getTeamEvaluationCount(teamId) {

    const { count, error } = await supabaseClient
        .from('evaluations')
        .select('id, players!inner(team_id)', {
            count: 'exact',
            head: true
        })
        .eq('players.team_id', teamId);

    if (error) {
        throw error;
    }

    return count ?? 0;

}

// Teamstatistieken laden
async function loadTeamStatistics(teamId) {

    const statistics = [

        {
            element: 'playerCount',
            load: () => getTeamRecordCount('players', teamId)
        },

        {
            element: 'evaluationCount',
            load: () => getTeamEvaluationCount(teamId)
        },

        {
            element: 'criteriaCount',
            load: () => getTeamRecordCount('criteria', teamId)
        },

        {
            element: 'blockCount',
            load: () => getTeamRecordCount(
                'development_blocks',
                teamId
            )
        }

    ];

    await Promise.all(

        statistics.map(async stat => {

            const element =
                document.getElementById(stat.element);

            try {

                element.textContent = await stat.load();

            } catch (error) {

                element.textContent = '-';

                console.error(
                    'Teamstatistiek ophalen mislukt:',
                    stat.element,
                    error
                );

                showMessage(
                    'Niet alle teamstatistieken konden worden geladen.',
                    'warning'
                );

            }

        })

    );

}

// Speelsters van het team ophalen
async function loadTeamPlayers(teamId) {

    const container =
        document.getElementById('teamPlayersContainer');

    try {

        const { data: players, error } = await supabaseClient
            .from('players')
            .select(`
                id,
                first_name,
                last_name,
                position,
                shirt_number,
                active
            `)
            .eq('team_id', teamId)
            .order('first_name', { ascending: true })
            .order('last_name', { ascending: true });

        if (error) {
            throw error;
        }

        container.replaceChildren();

        // Geen speelsters gevonden
        if (players.length === 0) {

            container.innerHTML = `
                <div class="stat-card text-center py-4">

                    <i class="bi bi-people stat-icon"
                       style="font-size: 40px;"></i>

                    <h5 class="mt-3">
                        Nog geen speelsters
                    </h5>

                    <p class="stat-label mb-0">
                        ${canManageTeamContent()
                            ? 'Voeg je eerste speelster toe.'
                            : 'Er zijn nog geen speelsters aan dit team toegevoegd.'}
                    </p>

                </div>
            `;

            return;

        }

        // Speelsters weergeven
        const grid = document.createElement('div');

        grid.className = 'row g-3';

        players.forEach(player => {

            const playerName = [
                player.first_name,
                player.last_name
            ].filter(Boolean).join(' ');

            const column = document.createElement('div');

            column.className = 'col-12 col-md-6 col-lg-4';

            column.innerHTML = `
                <div class="stat-card">

                    <div class="d-flex align-items-center gap-3">

                        <div class="d-flex align-items-center
                                    justify-content-center
                                    rounded-circle"
                             style="width: 50px;
                                    height: 50px;
                                    flex-shrink: 0;
                                    background: #442039;
                                    color: #ec4899;
                                    font-weight: bold;">

                            <span class="player-initial"></span>

                        </div>

                        <div class="flex-grow-1" style="min-width: 0;">

                            <div class="player-name fw-bold" style="overflow-wrap: anywhere;"></div>

                            <div class="player-position stat-label"></div>
                            <div class="player-status small mt-1"></div>

                        </div>

                        <div class="player-number fw-bold text-dcg"></div>

                    </div>

                    <a class="btn btn-dcg w-100 mt-3 player-profile-link">

                        Speelster bekijken

                        <i class="bi bi-arrow-right"></i>

                    </a>

                </div>
            `;

            column.querySelector('.player-initial').textContent =
                [player.first_name, player.last_name]
                    .filter(Boolean)
                    .map(name => name.trim().charAt(0).toUpperCase())
                    .join('');

            const status = column.querySelector('.player-status');
            status.textContent = player.active ? '● Actief' : '● Inactief';
            status.style.color = player.active ? '#4ade80' : '#a1a1b0';

            column.querySelector('.player-name').textContent =
                playerName;

            column.querySelector('.player-position').textContent =
                player.position || 'Geen positie';

            column.querySelector('.player-number').textContent =
                player.shirt_number != null
                    ? '#' + player.shirt_number
                    : '-';

            column.querySelector('.player-profile-link').href =
                'speler.html?id=' + encodeURIComponent(player.id);

            grid.appendChild(column);

        });

        container.appendChild(grid);

    } catch (error) {

        console.error('Speelsters ophalen mislukt:', error);

        container.innerHTML = `
            <div class="stat-card text-center py-4">

                <i class="bi bi-exclamation-circle text-danger"></i>

                <p class="mt-2 mb-0">
                    Speelsters konden niet worden opgehaald.
                </p>

            </div>
        `;

    }

}

// Formulier voor team wijzigen initialiseren
function initializeEditTeamForm(user) {

    if (!isCurrentTeamOwner(user)) return;

    const editButton =
        document.getElementById('editTeamButton');

    const form =
        document.getElementById('editTeamForm');

    const modalElement =
        document.getElementById('editTeamModal');

    const updateButton =
        document.getElementById('updateTeamButton');

    const messageContainer =
        document.getElementById('editTeamMessage');

    const nameInput =
        document.getElementById('editTeamName');

    const seasonInput =
        document.getElementById('editTeamSeason');

    const modal =
        bootstrap.Modal.getOrCreateInstance(modalElement);

    let saving = false;

    // Melding binnen het formulier
    function showEditMessage(message, type = 'danger') {

        const alert = document.createElement('div');

        alert.className = `alert alert-${type}`;

        alert.textContent = message;

        messageContainer.replaceChildren(alert);

    }

    // Knop Team wijzigen activeren
    editButton.disabled = false;

    editButton.addEventListener('click', () => {

        if (!isCurrentTeamOwner(user) || saving) {
            return;
        }

        messageContainer.replaceChildren();

        nameInput.value = currentTeam.name;

        seasonInput.value = currentTeam.season || '';

        updateButton.disabled = false;

        modal.show();

    });

    // Cursor in teamnaam plaatsen
    modalElement.addEventListener('shown.bs.modal', () => {

        nameInput.focus();

    });

    // Voorkomen dat formulier sluit tijdens opslaan
    modalElement.addEventListener('hide.bs.modal', event => {

        if (saving) {
            event.preventDefault();
        }

    });

    // Wijzigingen opslaan
    form.addEventListener('submit', async event => {

        event.preventDefault();

        if (saving || !isCurrentTeamOwner(user)) {
            return;
        }

        messageContainer.replaceChildren();

        const name = nameInput.value.trim();

        const season = seasonInput.value.trim();

        // Verplichte velden controleren
        if (!name || !season) {

            showEditMessage(
                'Vul alle verplichte velden in.'
            );

            return;

        }

        // Seizoenformaat controleren
        if (!/^\d{4}\/\d{4}$/.test(season)) {

            showEditMessage(
                'Gebruik het seizoenformaat 2026/2027.'
            );

            return;

        }

        const [startYear, endYear] =
            season.split('/').map(Number);

        if (endYear !== startYear + 1) {

            showEditMessage(
                'Het eindjaar moet één jaar na het startjaar liggen.'
            );

            return;

        }

        // Controleren of gegevens zijn gewijzigd
        if (
            name === currentTeam.name &&
            season === currentTeam.season
        ) {

            showEditMessage(
                'Er zijn geen wijzigingen aangebracht.',
                'info'
            );

            return;

        }

        saving = true;

        updateButton.disabled = true;

        updateButton.innerHTML = `
            <span class="spinner-border
                         spinner-border-sm me-2"></span>
            Opslaan...
        `;

        try {

            // Controleren op dubbele teams
            const { data: existingTeams, error: checkError } =
                await supabaseClient
                    .from('teams')
                    .select('id, name')
                    .eq('trainer_id', user.id)
                    .eq('season', season)
                    .neq('id', currentTeam.id);

            if (checkError) {
                throw checkError;
            }

            const duplicate = existingTeams.some(team =>
                team.name.trim().toLowerCase() ===
                name.toLowerCase()
            );

            if (duplicate) {

                showEditMessage(
                    'Dit team bestaat al voor dit seizoen.',
                    'warning'
                );

                return;

            }

            // Team wijzigen in Supabase
            const { data: updatedTeam, error } =
                await supabaseClient
                    .from('teams')
                    .update({
                        name: name,
                        season: season
                    })
                    .eq('id', currentTeam.id)
                    .eq('trainer_id', user.id)
                    .select('id, name, season, trainer_id')
                    .single();

            if (error) {
                throw error;
            }

            // Actuele teamgegevens bijwerken
            currentTeam = updatedTeam;

            document.getElementById('teamName').textContent =
                updatedTeam.name;

            document.getElementById('teamSeason').textContent =
                'Seizoen ' + updatedTeam.season;

            document.title =
                updatedTeam.name + ' | DCG Player Development';

            // Formulier sluiten
            saving = false;

            modal.hide();

            showMessage(
                'De teamgegevens zijn succesvol gewijzigd.',
                'success'
            );

        } catch (error) {

            console.error(
                'Team wijzigen mislukt:',
                error
            );

            showEditMessage(
                'De wijzigingen konden niet worden opgeslagen.'
            );

        } finally {

            saving = false;

            updateButton.disabled = false;

            updateButton.innerHTML = `
                <i class="bi bi-floppy me-1"></i>
                Wijzigingen opslaan
            `;

        }

    });

}
// Veiligheidscontroles voor team verwijderen
async function getTeamDeletionCounts(teamId) {

    const [players, evaluations, criteria, blocks] =
        await Promise.all([

            getTeamRecordCount('players', teamId),

            getTeamEvaluationCount(teamId),

            getTeamRecordCount('criteria', teamId),

            getTeamRecordCount('development_blocks', teamId)

        ]);

    return {
        players,
        evaluations,
        criteria,
        blocks
    };

}


// Formulier voor team verwijderen initialiseren
function initializeDeleteTeamForm(user) {

    if (!isCurrentTeamOwner(user)) return;

    const deleteButton =
        document.getElementById('deleteTeamButton');

    const modalElement =
        document.getElementById('deleteTeamModal');

    const form =
        document.getElementById('deleteTeamForm');

    const confirmButton =
        document.getElementById('confirmDeleteTeamButton');

    const confirmationInput =
        document.getElementById('deleteTeamConfirmation');

    const safetyMessage =
        document.getElementById('deleteSafetyMessage');

    const messageContainer =
        document.getElementById('deleteTeamMessage');

    const modal =
        bootstrap.Modal.getOrCreateInstance(modalElement);

    let canDelete = false;

    let deleting = false;

    let checking = false;


    // Melding tonen
    function showDeleteMessage(message, type = 'danger') {

        const alert = document.createElement('div');

        alert.className = `alert alert-${type}`;

        alert.textContent = message;

        messageContainer.replaceChildren(alert);

    }


    // Bevestigingsknop controleren
    function updateConfirmButton() {

        confirmButton.disabled =

            !isCurrentTeamOwner(user) ||

            !canDelete ||

            deleting ||

            checking ||

            confirmationInput.value !== currentTeam.name;

    }


    // Veiligheidscontroles uitvoeren
    async function checkDeletionSafety() {

        canDelete = false;

        checking = true;

        confirmationInput.disabled = true;

        updateConfirmButton();

        safetyMessage.className = 'alert alert-info';

        safetyMessage.textContent =
            'Veiligheidscontroles worden uitgevoerd...';

        try {

            const counts =
                await getTeamDeletionCounts(currentTeam.id);

            document.getElementById('deletePlayerCount')
                .textContent = counts.players;

            document.getElementById('deleteEvaluationCount')
                .textContent = counts.evaluations;

            document.getElementById('deleteCriteriaCount')
                .textContent = counts.criteria;

            document.getElementById('deleteBlockCount')
                .textContent = counts.blocks;

            canDelete =
                counts.players === 0 &&
                counts.evaluations === 0 &&
                counts.criteria === 0 &&
                counts.blocks === 0;

            if (canDelete) {

                safetyMessage.className =
                    'alert alert-success';

                safetyMessage.textContent =
                    'Alle veiligheidscontroles zijn geslaagd. ' +
                    'Het team bevat geen gekoppelde gegevens.';

                confirmationInput.disabled = false;

            } else {

                safetyMessage.className =
                    'alert alert-warning';

                safetyMessage.textContent =
                    'Dit team kan niet worden verwijderd, ' +
                    'omdat er gekoppelde gegevens aanwezig zijn.';

            }

        } catch (error) {

            console.error(
                'Veiligheidscontrole mislukt:',
                error
            );

            canDelete = false;

            safetyMessage.className =
                'alert alert-danger';

            safetyMessage.textContent =
                'De veiligheidscontroles konden niet worden uitgevoerd.';

        } finally {

            checking = false;

            updateConfirmButton();

        }

    }


    // Verwijderknop activeren
    deleteButton.disabled = false;


    // Bevestigingsvenster openen
    deleteButton.addEventListener('click', async () => {

        if (!isCurrentTeamOwner(user) || deleting || checking) {
            return;
        }

        canDelete = false;

        form.reset();

        messageContainer.replaceChildren();

        confirmationInput.disabled = true;

        confirmButton.disabled = true;

        document.getElementById('deleteTeamName')
            .textContent = currentTeam.name;

        document.getElementById('deleteTeamSeason')
            .textContent = 'Seizoen ' + currentTeam.season;

        document.getElementById('deleteConfirmationName')
            .textContent = currentTeam.name;

        [
            'deletePlayerCount',
            'deleteEvaluationCount',
            'deleteCriteriaCount',
            'deleteBlockCount'
        ].forEach(id => {

            document.getElementById(id).textContent = '-';

        });

        modal.show();

        await checkDeletionSafety();

    });


    // Ingevoerde teamnaam controleren
    confirmationInput.addEventListener(
        'input',
        updateConfirmButton
    );


    // Voorkomen dat venster tijdens controle of verwijderen sluit
    modalElement.addEventListener('hide.bs.modal', event => {

        if (deleting || checking) {
            event.preventDefault();
        }

    });


    // Team definitief verwijderen
    form.addEventListener('submit', async event => {

        event.preventDefault();

        if (
            !isCurrentTeamOwner(user) ||
            !canDelete ||
            deleting ||
            checking ||
            confirmationInput.value !== currentTeam.name
        ) {
            return;
        }

        deleting = true;

        messageContainer.replaceChildren();

        confirmButton.disabled = true;

        confirmationInput.disabled = true;

        confirmButton.innerHTML = `
            <span class="spinner-border
                         spinner-border-sm me-2"></span>
            Verwijderen...
        `;

        try {

            // Laatste veiligheidscontrole
            const counts =
                await getTeamDeletionCounts(currentTeam.id);

            if (
                counts.players > 0 ||
                counts.evaluations > 0 ||
                counts.criteria > 0 ||
                counts.blocks > 0
            ) {

                canDelete = false;

                await checkDeletionSafety();

                showDeleteMessage(
                    'Het team bevat inmiddels gekoppelde gegevens.'
                );

                return;

            }

            // Team verwijderen
            const { data, error } = await supabaseClient
                .from('teams')
                .delete()
                .eq('id', currentTeam.id)
                .eq('trainer_id', user.id)
                .eq('name', currentTeam.name)
                .select('id')
                .single();

            if (error) {
                throw error;
            }

            if (!data) {
                throw new Error('Team is niet verwijderd.');
            }

            // Terug naar dashboard
            window.location.replace('index.html');

        } catch (error) {

            console.error(
                'Team verwijderen mislukt:',
                error
            );

            if (error.code === '23503') {

                showDeleteMessage(
                    'Het team kan niet worden verwijderd ' +
                    'omdat er gekoppelde gegevens aanwezig zijn.'
                );

            } else {

                showDeleteMessage(
                    'Het team kon niet worden verwijderd. ' +
                    'Vernieuw de pagina en probeer het opnieuw.'
                );

            }

            await checkDeletionSafety();

        } finally {

            deleting = false;

            confirmationInput.disabled = !canDelete;

            confirmButton.innerHTML = `
                <i class="bi bi-trash me-1"></i>
                Definitief verwijderen
            `;

            updateConfirmButton();

        }

    });

}
// Teamdetailpagina initialiseren
async function loadTeamCriteria(teamId) {
    const container = document.getElementById('teamCriteriaContainer');
    container.textContent = 'Criteria laden...';
    try {
        const {data, error} = await supabaseClient.from('criteria')
            .select('id,name,category,active,sort_order').eq('team_id', teamId)
            .order('sort_order').order('name').order('id').limit(6);
        if (error) throw error;
        container.replaceChildren();
        if (!data.length) { container.textContent = 'Nog geen criteria.'; return; }
        for (const criterion of data.slice(0,5)) {
            const card = document.createElement('div');
            card.className = 'stat-card d-flex align-items-center gap-3 mb-2';
            const icon = document.createElement('i'); icon.className = 'bi bi-clipboard-check stat-icon';
            const info = document.createElement('div'); info.className = 'flex-grow-1';
            const name = document.createElement('div'); name.className = 'fw-bold'; name.textContent = criterion.name;
            const category = document.createElement('div'); category.className = 'stat-label'; category.textContent = criterion.category || 'Geen categorie';
            info.append(name, category);
            const badge = document.createElement('span'); badge.className = 'badge ' + (criterion.active ? 'bg-success' : 'bg-secondary'); badge.textContent = criterion.active ? 'Actief' : 'Inactief';
            card.append(icon, info, badge); container.append(card);
        }
        if (data.length > 5) { const note = document.createElement('p'); note.className = 'stat-label'; note.textContent = 'Bekijk alle criteria via de knop hieronder.'; container.append(note); }
    } catch (error) { console.error(error); container.textContent = 'Criteria konden niet worden geladen.'; }
}

async function loadTeamBlocks(teamId) {
    const container = document.getElementById('teamBlocksContainer');
    container.textContent = 'Ontwikkelblokken laden...';
    try {
        const {data, error} = await supabaseClient.from('development_blocks')
            .select('id,name,start_date,end_date,active').eq('team_id', teamId)
            .order('start_date').order('name').order('id').limit(6);
        if (error) throw error;
        container.replaceChildren();
        if (!data.length) { container.textContent = 'Nog geen ontwikkelblokken.'; return; }
        for (const criterion of data.slice(0,5)) {
            const card = document.createElement('div');
            card.className = 'stat-card d-flex align-items-center gap-3 mb-2';
            const icon = document.createElement('i'); icon.className = 'bi bi-calendar3 stat-icon';
            const info = document.createElement('div'); info.className = 'flex-grow-1';
            const name = document.createElement('div'); name.className = 'fw-bold'; name.textContent = criterion.name;
            const category = document.createElement('div'); category.className = 'stat-label'; category.textContent = [criterion.start_date, criterion.end_date].map(d => d ? d.split('-').reverse().join('-') : '–').join(' t/m ');
            info.append(name, category);
            const badge = document.createElement('span'); badge.className = 'badge ' + (criterion.active ? 'bg-success' : 'bg-secondary'); badge.textContent = criterion.active ? 'Actief' : 'Inactief';
            card.append(icon, info, badge); container.append(card);
        }
        if (data.length > 5) { const note = document.createElement('p'); note.className = 'stat-label'; note.textContent = 'Bekijk alle ontwikkelblokken via de knop hieronder.'; container.append(note); }
    } catch (error) { console.error(error); container.textContent = 'Ontwikkelblokken konden niet worden geladen.'; }
}

document.addEventListener('DOMContentLoaded', async () => {

    try {

        const user = await requireAuth();

        if (!user) {
            return;
        }

        const teamId = getTeamId();

        // Controleren of een geldig team-ID aanwezig is
        const uuidPattern =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (!teamId || !uuidPattern.test(teamId)) {

            window.location.replace('index.html');

            return;

        }

        // Eerst team en toegangsrechten controleren.
        // Ook gekoppelde trainers kunnen dit team ophalen via RLS.
        await loadTeamDetails(teamId);

        const canManage = canManageTeamContent();

        const blocksUrl = 'ontwikkelblokken.html?team=' + encodeURIComponent(teamId);
        enableTeamLink('manageBlocksLink', blocksUrl);
        enableTeamLink('allTeamBlocksLink', blocksUrl);
        document.getElementById('manageBlocksLink').querySelector('.stat-label').textContent =
            canManage ? 'Beheer ontwikkelperiodes.' : 'Bekijk ontwikkelperiodes.';

        const criteriaUrl = 'criteria.html?team=' + encodeURIComponent(teamId);
        const criteriaLink = enableTeamLink('manageCriteriaLink', criteriaUrl);
        enableTeamLink('allTeamCriteriaLink', criteriaUrl);
        criteriaLink.querySelector('.fw-bold').textContent =
            canManage ? 'Criteria beheren' : 'Criteria bekijken';
        criteriaLink.querySelector('.stat-label').textContent =
            canManage ? 'Beheer evaluatiecriteria.' : 'Bekijk evaluatiecriteria.';

        // Hoofdtrainers en eigenaren mogen inhoud beheren.
        // Assistenten behouden leeslinks en toegang tot evaluaties.
        for (const [id, url] of [
            ['addTeamBlockButton', blocksUrl],
            ['addTeamCriterionButton', criteriaUrl],
            ['addPlayerButton', 'spelers.html?team=' + encodeURIComponent(teamId)]
        ]) {
            const button = document.getElementById(id);
            button.hidden = !canManage;
            button.disabled = !canManage;
            if (canManage) {
                button.addEventListener('click', () => {
                    if (canManageTeamContent()) window.location.href = url + '&add=1';
                });
            }
        }

        // Alleen de teameigenaar mag het team zelf of de teamtoegang beheren.
        if (isCurrentTeamOwner(user)) {
            initializeEditTeamForm(user);
            initializeDeleteTeamForm(user);
            enableTeamLink(
                'teamTrainerManagementLink',
                'trainerbeheer.html?team=' + encodeURIComponent(teamId)
            );
            document.getElementById('teamOwnerActions').hidden = false;
        }

        document.getElementById('teamLoadingStatus').hidden = true;
        document.getElementById('teamPageContent').hidden = false;

        // Daarna teamgegevens ophalen
        await Promise.all([

            loadTeamStatistics(teamId),

            loadTeamPlayers(teamId),
            loadTeamCriteria(teamId),
            loadTeamBlocks(teamId)

        ]);

    } catch (error) {

        console.error('Teamdetailpagina fout:', error);

        resetTeamAccess();
        document.getElementById('teamLoadingStatus').hidden = true;
        document.getElementById('teamName').textContent = 'Team niet beschikbaar';

        for (const id of [
            'teamPlayersContainer', 'teamCriteriaContainer', 'teamBlocksContainer'
        ]) {
            document.getElementById(id).replaceChildren();
        }
        showMessage(
            'Het team kon niet worden geladen of je hebt geen toegang.',
            'danger'
        );

    }

});
