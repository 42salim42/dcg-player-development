// DCG Player Development
// Dashboard functionaliteit

// Aantal records ophalen uit Supabase
async function getRecordCount(table) {

    const { count, error } = await supabaseClient
        .from(table)
        .select('id', {
            count: 'exact',
            head: true
        });

    if (error) {
        throw error;
    }

    return count ?? 0;

}


// Dashboard statistieken laden
async function loadDashboardStatistics() {

    const statistics = [
        {
            table: 'players',
            element: 'playerCount'
        },
        {
            table: 'evaluations',
            element: 'evaluationCount'
        },
        {
            table: 'development_blocks',
            element: 'blockCount'
        }
    ];

    await Promise.all(

        statistics.map(async (stat) => {

            const element = document.getElementById(stat.element);

            try {

                const count = await getRecordCount(stat.table);

                element.textContent = count;

            } catch (error) {

                element.textContent = '-';

                console.error(
                    'Statistiek ophalen mislukt:',
                    stat.table,
                    error
                );

                showMessage(
                    'Niet alle statistieken konden worden geladen.',
                    'warning'
                );

            }

        })

    );

}

// Teamrollen ophalen uit de bestaande, beveiligde databasefunctie.
const dashboardTeamRoles = Object.freeze({
    owner: { label: 'Teameigenaar', badge: 'text-bg-success' },
    head_coach: { label: 'Hoofdtrainer', badge: 'text-bg-primary' },
    assistant_coach: { label: 'Assistent-trainer', badge: 'text-bg-secondary' }
});

async function getDashboardTeamRole(teamId) {
    try {
        const { data, error } = await supabaseClient.rpc(
            'get_my_team_role',
            { p_team_id: teamId }
        );

        if (error) throw error;

        return typeof data === 'string' &&
            Object.prototype.hasOwnProperty.call(dashboardTeamRoles, data)
            ? data : null;

    } catch (error) {
        console.error('Teamrol ophalen mislukt:', error?.code || 'onbekend');
        return null;
    }
}

function updateDashboardTeamActions(roles) {
    const trainerManagement = document.getElementById('trainerManagementTile');
    const playersDescription = document.getElementById('playersMenuDescription');

    // Alleen de eigenaar van minstens één team krijgt de beheerlink.
    if (trainerManagement) {
        trainerManagement.hidden = !roles.includes('owner');
    }

    // Iedere gekoppelde trainer kan speelsters bekijken.
    if (playersDescription) {
        playersDescription.textContent =
            roles.some(role => role === 'owner' || role === 'head_coach')
                ? 'Bekijk en beheer spelersprofielen.'
                : 'Bekijk spelersprofielen.';
    }
}

// Teamoverzicht ophalen
async function loadDashboardTeams() {

    const container = document.getElementById('teamsContainer');

    // Beheeracties blijven verborgen zolang de rollen niet bevestigd zijn.
    updateDashboardTeamActions([]);

    try {

        const { data: teams, error } = await supabaseClient
            .from('teams')
            .select(`
                id,
                name,
                season,
                players (
                    id,
                    evaluations (id)
                )
            `)
            .order('name', { ascending: true });

        if (error) {
            throw error;
        }

        const roles = await Promise.all(
            teams.map(team => getDashboardTeamRole(team.id))
        );

        updateDashboardTeamActions(roles);

        if (roles.some(role => role === null)) {
            showMessage(
                'Niet alle teamrollen konden worden vastgesteld. Beheeracties blijven voor deze teams verborgen.',
                'warning'
            );
        }

        container.replaceChildren();

        // Controleren of er teams bestaan
        if (teams.length === 0) {

            container.innerHTML = `
                <div class="col-12">
                    <div class="stat-card text-center py-4">

                        <i class="bi bi-people stat-icon"
                           style="font-size: 40px;"></i>

                        <h5 class="mt-3">
                            Nog geen teams
                        </h5>

                        <p class="stat-label mb-0">
                            Voeg je eerste team toe om te beginnen.
                        </p>

                    </div>
                </div>
            `;

            return;

        }

        // Teams weergeven
        teams.forEach((team, index) => {

            const role = roles[index];
            const roleInfo = role ? dashboardTeamRoles[role] : null;
            const playerCount = team.players?.length ?? 0;

            const evaluationCount = (team.players ?? [])
                .reduce((total, player) => {
                    return total + (player.evaluations?.length ?? 0);
                }, 0);

            const column = document.createElement('div');

            column.className = 'col-12 col-md-6 col-lg-4';

            column.innerHTML = `
                <div class="stat-card">

                    <div class="d-flex align-items-center gap-3">

                        <i class="bi bi-shield-fill stat-icon"
                           style="font-size: 35px;"></i>

                        <div>
                            <h5 class="team-name mb-1"></h5>
                            <div class="team-season stat-label"></div>
                            <span class="team-role badge mt-2"></span>
                        </div>

                    </div>

                    <hr>

                    <div class="row text-center">

                        <div class="col-6">
                            <div class="stat-number">${playerCount}</div>
                            <div class="stat-label">Speelsters</div>
                        </div>

                        <div class="col-6">
                            <div class="stat-number">${evaluationCount}</div>
                            <div class="stat-label">Evaluaties</div>
                        </div>

                    </div>

<a href="team.html?id=${encodeURIComponent(team.id)}"
   class="btn btn-dcg w-100 mt-3">

    Team bekijken

    <i class="bi bi-arrow-right"></i>

</a>

                </div>
            `;

            column.querySelector('.team-name').textContent =
                team.name;

            column.querySelector('.team-season').textContent =
                'Seizoen ' + (team.season || '-');

            const roleBadge = column.querySelector('.team-role');

            roleBadge.classList.add(roleInfo?.badge || 'text-bg-secondary');
            roleBadge.textContent = roleInfo?.label || 'Rol niet beschikbaar';

            // De server controleert zelf opnieuw de bevoegdheid op Trainerbeheer.
            if (role === 'owner') {
                const managementLink = document.createElement('a');
                managementLink.href =
                    'trainerbeheer.html?team=' + encodeURIComponent(team.id);
                managementLink.className = 'btn btn-outline-light w-100 mt-2';
                managementLink.textContent = 'Trainerbeheer';
                column.querySelector('.stat-card').appendChild(managementLink);
            }

            container.appendChild(column);

        });

    } catch (error) {

        updateDashboardTeamActions([]);
        console.error('Teams ophalen mislukt:', error);

        container.innerHTML = `
            <div class="col-12">
                <div class="stat-card text-center py-4">
                    <i class="bi bi-exclamation-circle text-danger"></i>
                    <p class="mt-2 mb-0">
                        Teams konden niet worden opgehaald.
                    </p>
                </div>
            </div>
        `;

    }

}
// Koppel uitsluitend de link in de kop direct vóór de eigen lijst.
function setDashboardSectionLink(container, destination) {
    const header = container?.previousElementSibling;
    if (!header) return;
    const links = [...header.querySelectorAll('a')];
    if (header.matches('a')) links.unshift(header);
    const matches = links.filter(link =>
        link.textContent.trim().replace(/\s+/g, ' ').includes('Bekijk alle')
    );
    if (matches.length === 1) {
        matches[0].href = destination;
    } else {
        console.warn('Dashboard: sectielink niet eenduidig gevonden', container.id);
    }
}

// Recente evaluaties ophalen
async function loadRecentEvaluations() {

    const container = document.getElementById(
        'recentEvaluationsContainer'
    );

    setDashboardSectionLink(container, "evaluaties.html");
    try {

        const { data: evaluations, error } = await supabaseClient
            .from('evaluations')
            .select(`
                id,
                evaluation_date,
                players (
                    first_name,
                    last_name,
                    teams (
                        name
                    )
                ),
                development_blocks (
                    name
                )
            `)
            .order('evaluation_date', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(5);

        if (error) {
            throw error;
        }

        container.replaceChildren();

        // Controleren of er evaluaties bestaan
        if (evaluations.length === 0) {

            container.innerHTML = `
                <div class="stat-card text-center py-4">

                    <i class="bi bi-clipboard-check stat-icon"
                       style="font-size: 40px;"></i>

                    <h5 class="mt-3">
                        Nog geen evaluaties
                    </h5>

                    <p class="stat-label mb-3">
                        De meest recente evaluaties verschijnen hier.
                    </p>

                    <a href="evaluatie.html"
                       class="btn btn-dcg">

                        <i class="bi bi-plus-lg"></i>
                        Nieuwe evaluatie

                    </a>

                </div>
            `;

            return;

        }

        // Kaart voor recente evaluaties
        const card = document.createElement('div');

        card.className = 'stat-card';

        evaluations.forEach((evaluation, index) => {

            const player = evaluation.players;

            const playerName = [
                player?.first_name,
                player?.last_name
            ].filter(Boolean).join(' ') || 'Onbekende speelster';

            const teamName = player?.teams?.name || '-';

            const blockName =
                evaluation.development_blocks?.name ||
                'Geen ontwikkelblok';

            const row = document.createElement('div');

            row.className =
                'd-flex align-items-center gap-3 py-3';

            if (index > 0) {

                row.style.borderTop = '1px solid #30303c';

            }

            row.innerHTML = `
                <div class="d-flex align-items-center
                            justify-content-center rounded-circle"
                     style="width: 44px;
                            height: 44px;
                            flex-shrink: 0;
                            background: #442039;
                            color: #ec4899;
                            font-weight: bold;">

                    <span class="player-initial"></span>

                </div>

                <div class="flex-grow-1">

                    <div class="player-name fw-bold"></div>

                    <div class="evaluation-info stat-label"></div>

                    <div class="evaluation-date stat-label"></div>

                </div>

                <a class="btn btn-sm text-dcg evaluation-detail-link"
                        aria-label="Evaluatie bekijken"
                        title="Evaluatie bekijken">

                    <i class="bi bi-chevron-right"></i>

                </a>
            `;

            row.querySelector('.evaluation-detail-link').href = 'evaluatiedetail.html?id=' + encodeURIComponent(evaluation.id);
            row.querySelector('.player-initial').textContent =
                playerName.charAt(0).toUpperCase();

            row.querySelector('.player-name').textContent =
                playerName;

            row.querySelector('.evaluation-info').textContent =
                teamName + ' · ' + blockName;

            row.querySelector('.evaluation-date').textContent =
                formatDate(evaluation.evaluation_date);

            card.appendChild(row);

        });

        container.appendChild(card);

    } catch (error) {

        console.error(
            'Recente evaluaties ophalen mislukt:',
            error
        );

        container.innerHTML = `
            <div class="stat-card text-center py-4">

                <i class="bi bi-exclamation-circle text-danger"></i>

                <p class="mt-2 mb-0">
                    Recente evaluaties konden niet worden opgehaald.
                </p>

            </div>
        `;

    }

}
// Openstaande ontwikkeldoelen ophalen
async function loadOpenGoals() {

    const container = document.getElementById(
        'openGoalsContainer'
    );

    setDashboardSectionLink(container, "ontwikkeldoelen.html");
    try {

        const { data: goals, error } = await supabaseClient
            .from('development_goals')
            .select(`
                id,
                title,
                description,
                target_date,
                status,
                players (
                    first_name,
                    last_name,
                    teams (
                        name
                    )
                )
            `)
            .in('status', ['open', 'in_progress'])
            .order('target_date', {
                ascending: true,
                nullsFirst: false
            })
            .order('created_at', { ascending: false })
            .limit(5);

        if (error) {
            throw error;
        }

        container.replaceChildren();

        // Controleren of er openstaande doelen bestaan
        if (goals.length === 0) {

            container.innerHTML = `
                <div class="stat-card text-center py-4">

                    <i class="bi bi-bullseye stat-icon"
                       style="font-size: 40px;"></i>

                    <h5 class="mt-3">
                        Geen openstaande ontwikkeldoelen
                    </h5>

                    <p class="stat-label mb-3">
                        Actieve ontwikkeldoelen verschijnen hier.
                    </p>

                    <a href="ontwikkeldoelen.html"
                       class="btn btn-dcg">

                        <i class="bi bi-graph-up-arrow"></i>
                        Naar ontwikkeldoelen

                    </a>

                </div>
            `;

            return;

        }

        // Ontwikkeldoelen weergeven
        const list = document.createElement('div');

        list.className = 'd-flex flex-column gap-3';

        goals.forEach(goal => {

            const playerName = [
                goal.players?.first_name,
                goal.players?.last_name
            ].filter(Boolean).join(' ') || 'Onbekende speelster';

            const teamName =
                goal.players?.teams?.name || '-';

            const inProgress =
                goal.status === 'in_progress';

            const card = document.createElement('div');

            card.className = 'stat-card';

            card.innerHTML = `
                <div class="d-flex align-items-center gap-3">

                    <i class="bi bi-bullseye stat-icon"></i>

                    <div class="goal-title fw-bold"></div>

                </div>

                <div class="goal-player stat-label mt-2"></div>

                <div class="goal-description stat-label mt-2"></div>

                <hr>

                <div class="d-flex justify-content-between
                            align-items-center flex-wrap gap-2">

                    <div class="stat-label">

                        <i class="bi bi-calendar-event"></i>

                        <span class="goal-date"></span>

                    </div>

                    <span class="goal-status badge"></span>

                </div>
            `;

            card.querySelector('.goal-title').textContent =
                goal.title;

            card.querySelector('.goal-player').textContent =
                playerName + ' · ' + teamName;

            card.querySelector('.goal-description').textContent =
                goal.description || '';

            card.querySelector('.goal-date').textContent =
                goal.target_date
                    ? formatDate(goal.target_date)
                    : 'Geen streefdatum';

            const statusElement =
                card.querySelector('.goal-status');

            statusElement.textContent =
                inProgress ? 'In uitvoering' : 'Openstaand';

            statusElement.classList.add(
                inProgress ? 'text-bg-warning' : 'text-bg-secondary'
            );

            const link = document.createElement('a');
            link.className='btn btn-outline-light btn-sm mt-2';
            link.textContent='Ontwikkeldoel bekijken';
            link.href='ontwikkeldoelen.html?goal='+encodeURIComponent(goal.id);
            card.appendChild(link);
            list.appendChild(card);

        });

        container.appendChild(list);

    } catch (error) {

        console.error(
            'Ontwikkeldoelen ophalen mislukt:',
            error
        );

        container.innerHTML = `
            <div class="stat-card text-center py-4">

                <i class="bi bi-exclamation-circle text-danger"></i>

                <p class="mt-2 mb-0">
                    Ontwikkeldoelen konden niet worden opgehaald.
                </p>

            </div>
        `;

    }

}

// Openstaande huiswerkopdrachten ophalen
async function loadOpenHomework() {

    const container = document.getElementById(
        'openHomeworkContainer'
    );

    setDashboardSectionLink(container, "huiswerk.html");
    try {

        const { data: homework, error } = await supabaseClient
            .from('homework')
            .select(`
                id,
                title,
                category,
                duration_minutes,
                completed,
                players (
                    first_name,
                    last_name,
                    teams (
                        name
                    )
                )
            `)
            .eq('completed', false)
            .order('created_at', { ascending: false })
            .limit(5);

        if (error) {
            throw error;
        }

        container.replaceChildren();

        // Controleren of er openstaande opdrachten bestaan
        if (homework.length === 0) {

            container.innerHTML = `
                <div class="stat-card text-center py-4">

                    <i class="bi bi-clipboard-list stat-icon"
                       style="font-size: 40px;"></i>

                    <h5 class="mt-3">
                        Geen openstaande huiswerkopdrachten
                    </h5>

                    <p class="stat-label mb-3">
                        Actieve huiswerkopdrachten verschijnen hier.
                    </p>

                    <a href="huiswerk.html"
                       class="btn btn-dcg">

                        <i class="bi bi-graph-up-arrow"></i>
                        Huiswerk beheren

                    </a>

                </div>
            `;

            return;

        }

        // Huiswerkopdrachten weergeven
        const list = document.createElement('div');

        list.className = 'd-flex flex-column gap-3';

        homework.forEach(item => {

            const playerName = [
                item.players?.first_name,
                item.players?.last_name
            ].filter(Boolean).join(' ') || 'Onbekende speelster';

            const teamName =
                item.players?.teams?.name || '-';

            const card = document.createElement('div');

            card.className = 'stat-card';

            card.innerHTML = `
                <div class="d-flex align-items-center gap-3">

                    <i class="bi bi-clipboard-list stat-icon"
                       style="font-size: 30px;"></i>

                    <div class="flex-grow-1">

                        <div class="homework-title fw-bold"></div>

                        <div class="homework-player stat-label"></div>

                    </div>

                </div>

                <hr>

                <div class="d-flex justify-content-between
                            align-items-center flex-wrap gap-2">

                    <div class="d-flex align-items-center
                                flex-wrap gap-3">

                        <span class="homework-category stat-label"></span>

                        <span class="stat-label">

                            <i class="bi bi-clock"></i>

                            <span class="homework-duration"></span>

                        </span>

                    </div>

                    <span class="badge text-bg-warning">
                        Openstaand
                    </span>

                </div>
            `;

            card.querySelector('.homework-title').textContent =
                item.title;

            card.querySelector('.homework-player').textContent =
                playerName + ' · ' + teamName;

            card.querySelector('.homework-category').textContent =
                item.category || 'Geen categorie';

            card.querySelector('.homework-duration').textContent =
                item.duration_minutes != null
                    ? item.duration_minutes + ' min'
                    : 'Geen trainingsduur';

            const link=document.createElement('a');link.className='btn btn-outline-light btn-sm mt-2';link.textContent='Huiswerk bekijken';link.href='huiswerk.html?homework='+encodeURIComponent(item.id);card.append(link);
            list.appendChild(card);

        });

        container.appendChild(list);

    } catch (error) {

        console.error(
            'Huiswerkopdrachten ophalen mislukt:',
            error
        );

        container.innerHTML = `
            <div class="stat-card text-center py-4">

                <i class="bi bi-exclamation-circle text-danger"></i>

                <p class="mt-2 mb-0">
                    Huiswerkopdrachten konden niet worden opgehaald.
                </p>

            </div>
        `;

    }

}
// Formulier voor nieuw team initialiseren
function initializeTeamForm(user) {

    const form = document.getElementById('addTeamForm');

    const modalElement = document.getElementById('addTeamModal');

    const saveButton = document.getElementById('saveTeamButton');

    const messageContainer = document.getElementById('teamFormMessage');

    const modal = bootstrap.Modal.getOrCreateInstance(modalElement);

    // Melding binnen het formulier weergeven
    function showTeamMessage(message, type = 'danger') {

        const alert = document.createElement('div');

        alert.className = `alert alert-${type}`;

        alert.textContent = message;

        messageContainer.replaceChildren(alert);

    }

    // Formulier voorbereiden bij openen
    modalElement.addEventListener('show.bs.modal', () => {

        form.reset();

        messageContainer.replaceChildren();

        const now = new Date();

        const year = now.getMonth() >= 6
            ? now.getFullYear()
            : now.getFullYear() - 1;

        document.getElementById('teamSeason').value =
            `${year}/${year + 1}`;

        saveButton.disabled = false;

    });

    // Cursor automatisch in teamnaam plaatsen
    modalElement.addEventListener('shown.bs.modal', () => {

        document.getElementById('teamName').focus();

    });

    // Team opslaan
    form.addEventListener('submit', async event => {

        event.preventDefault();

        messageContainer.replaceChildren();

        const name = document.getElementById('teamName')
            .value.trim();

        const season = document.getElementById('teamSeason')
            .value.trim();

        // Verplichte velden controleren
        if (!name || !season) {

            showTeamMessage('Vul alle verplichte velden in.');

            return;

        }

        // Seizoen controleren
        if (!/^\d{4}\/\d{4}$/.test(season)) {

            showTeamMessage(
                'Gebruik het seizoenformaat 2026/2027.'
            );

            return;

        }

        const [startYear, endYear] =
            season.split('/').map(Number);

        if (endYear !== startYear + 1) {

            showTeamMessage(
                'Het eindjaar moet één jaar na het startjaar liggen.'
            );

            return;

        }

        saveButton.disabled = true;

        saveButton.innerHTML = `
            <span class="spinner-border spinner-border-sm me-2"></span>
            Opslaan...
        `;

        try {

            // Controleren op bestaande teams
            const { data: existingTeams, error: checkError } =
                await supabaseClient
                    .from('teams')
                    .select('id, name')
                    .eq('trainer_id', user.id)
                    .eq('season', season);

            if (checkError) {

                throw checkError;

            }

            const duplicate = existingTeams.some(team =>
                team.name.trim().toLowerCase() ===
                name.toLowerCase()
            );

            if (duplicate) {

                showTeamMessage(
                    'Dit team bestaat al voor dit seizoen.',
                    'warning'
                );

                return;

            }

            // Nieuw team opslaan
            const { error } = await supabaseClient
                .from('teams')
                .insert({

                    trainer_id: user.id,

                    name: name,

                    season: season

                });

            if (error) {

                throw error;

            }

            // Formulier sluiten
            modal.hide();

            form.reset();

            // Dashboard vernieuwen
            await Promise.all([

                loadDashboardTeams(),

                loadDashboardStatistics()

            ]);

            showMessage(
                `Team ${name} is succesvol aangemaakt.`,
                'success'
            );

        } catch (error) {

            console.error('Team opslaan mislukt:', error);

            showTeamMessage(
                'Het team kon niet worden opgeslagen. Probeer het opnieuw.'
            );

        } finally {

            saveButton.disabled = false;

            saveButton.innerHTML = `
                <i class="bi bi-floppy me-1"></i>
                Team opslaan
            `;

        }

    });

}
// Dashboard initialiseren
document.addEventListener('DOMContentLoaded', async () => {

    const trainerName = document.getElementById('trainerName');
    const logoutButton = document.getElementById('logoutButton');

    try {

        // Sessie controleren
        const user = await requireAuth();

        if (!user) {
            return;
        }

        initializeTeamForm(user);

        // Uitlogknop activeren
        logoutButton.disabled = false;

        logoutButton.addEventListener('click', async () => {

            logoutButton.disabled = true;

            clearMessage();

            try {

                await logout();

            } catch (error) {

                showMessage(
                    'Uitloggen is niet gelukt. Probeer het opnieuw.',
                    'danger'
                );

                logoutButton.disabled = false;

            }

        });

        // Trainersprofiel ophalen
        const profile = await getTrainerProfile();

        if (!profile) {
            throw new Error('Trainersprofiel niet gevonden.');
        }

        // Naam trainer weergeven
        if (trainerName) {
            trainerName.textContent = profile.full_name;
        }

// Dashboardgegevens laden
await Promise.all([
    loadDashboardStatistics(),
    loadDashboardTeams(),
    loadRecentEvaluations(),
    loadOpenGoals(),
    loadOpenHomework()
]);

    } catch (error) {

        console.error('Dashboard fout:', error);

        showMessage(
            'Het dashboard kon niet volledig worden geladen.',
            'danger'
        );

    }

});
