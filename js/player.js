
// DCG Player Development
// Individueel spelersprofiel

let currentPlayer = null;
let currentPlayerTeamRole = null;

const playerProfileRoleLabels = Object.freeze({
    owner: { label: 'Teameigenaar', badge: 'text-bg-success' },
    head_coach: { label: 'Hoofdtrainer', badge: 'text-bg-primary' },
    assistant_coach: { label: 'Assistent-trainer', badge: 'text-bg-secondary' }
});

function canManagePlayerProfile() {
    return Boolean(currentPlayer) &&
        (currentPlayerTeamRole === 'owner' || currentPlayerTeamRole === 'head_coach');
}

async function fetchPlayerProfileTeamRole(teamId) {
    const { data, error } = await supabaseClient.rpc(
        'get_my_team_role', { p_team_id: teamId }
    );
    if (error) throw error;
    if (typeof data !== 'string' ||
        !Object.prototype.hasOwnProperty.call(playerProfileRoleLabels, data)) {
        throw new Error('Geen geldige teamrol.');
    }
    return data;
}

function refreshPlayerProfileActions() {
    const canManage = canManagePlayerProfile();
    for (const id of ['editPlayerButton', 'deletePlayerButton']) {
        const button = document.getElementById(id);
        button.hidden = !canManage;
        button.disabled = !canManage;
    }
    const badge = document.getElementById('profileTrainerRole');
    const info = currentPlayerTeamRole ? playerProfileRoleLabels[currentPlayerTeamRole] : null;
    badge.className = 'badge mt-2 ' + (info?.badge || 'text-bg-secondary');
    badge.textContent = info ? 'Jouw rol: ' + info.label : 'Trainerrol niet beschikbaar';
}

// Hercontrole bij schrijven; de database controleert de bevoegdheid opnieuw.
async function assertCanManagePlayerProfile(teamId) {
    if (!currentPlayer || currentPlayer.team_id !== teamId) {
        throw new Error('Ongeldig spelersprofiel.');
    }
    try {
        currentPlayerTeamRole = await fetchPlayerProfileTeamRole(teamId);
    } catch (error) {
        currentPlayerTeamRole = null;
        refreshPlayerProfileActions();
        throw error;
    }
    refreshPlayerProfileActions();
    if (!canManagePlayerProfile()) {
        throw new Error('Geen beheerrechten voor deze speelster.');
    }
}


// Spelers-ID ophalen uit de URL
function getPlayerId() {

    const params = new URLSearchParams(
        window.location.search
    );

    return params.get('id');

}


// UUID controleren
function isValidPlayerId(id) {

    return typeof id === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
            .test(id);

}


// Spelersgegevens ophalen
async function loadPlayerProfile(playerId) {

    const { data, error } = await supabaseClient
        .from('players')
        .select(`
            id,
            team_id,
            first_name,
            last_name,
            birth_date,
            position,
            shirt_number,
            preferred_foot,
            player_role,
            active,
            teams (
                name,
                season
            )
        `)
        .eq('id', playerId)
        .maybeSingle();

    if (error) {
        throw error;
    }

    return data;

}

// Leeftijd automatisch berekenen
function calculatePlayerAge(birthDate) {

    if (!birthDate) {
        return null;
    }

    const [year, month, day] =
        birthDate.split('-').map(Number);

    const today = new Date();

    let age = today.getFullYear() - year;

    const currentMonth = today.getMonth() + 1;
    const currentDay = today.getDate();

    // Controleren of de verjaardag al is geweest
    if (
        currentMonth < month ||
        (
            currentMonth === month &&
            currentDay < day
        )
    ) {
        age--;
    }

    return age >= 0 ? age : null;

}
// Gegevens weergeven
function renderPlayerProfile(player) {

    const fullName = [
        player.first_name,
        player.last_name
    ].filter(Boolean).join(' ');

    const initials = (
        (player.first_name?.charAt(0) || '') +
        (player.last_name?.charAt(0) || '')
    ).toUpperCase();


    // Naam en initialen
    document.getElementById('profileName')
        .textContent = fullName;

    document.getElementById('profileInitials')
        .textContent = initials;


    // Team en seizoen
    document.getElementById('profileTeam')
        .textContent = [
            player.teams?.name,
            player.teams?.season
        ].filter(Boolean).join(' · ') || '-';


    // Rugnummer
    document.getElementById('profileShirtNumber')
        .textContent =
            player.shirt_number !== null
                ? '#' + player.shirt_number
                : '-';


    // Geboortedatum
    document.getElementById('profileBirthDate')
        .textContent = player.birth_date
            ? player.birth_date.split('-').reverse().join('-')
            : '-';

// Leeftijd weergeven
const age = calculatePlayerAge(player.birth_date);

document.getElementById('profileAge')
    .textContent =
        age !== null
            ? `${age} jaar`
            : '-';
    // Voetbalgegevens
    document.getElementById('profilePosition')
        .textContent = player.position || '-';

    document.getElementById('profilePreferredFoot')
        .textContent = player.preferred_foot || '-';

    document.getElementById('profileRole')
        .textContent = player.player_role || '-';


    // Actieve status
    const status =
        document.getElementById('profileStatus');

    status.textContent =
        player.active ? '● Actief' : '● Inactief';

    status.style.color =
        player.active ? '#86efac' : '#fbbf24';

    document.getElementById('profileActive')
        .textContent =
            player.active ? 'Actief' : 'Inactief';


    const newEvaluation = document.getElementById('newEvaluationButton');
    if (newEvaluation) {
        newEvaluation.disabled = !player.active;
        newEvaluation.onclick = () => {
            if (currentPlayer?.active) location.href = 'evaluatie.html?' + new URLSearchParams({team: currentPlayer.team_id, player: currentPlayer.id});
        };
    }
    // Na een wijziging van de actieve status blijven deze acties synchroon.
    for (const id of ['addGoalButton', 'addHomeworkButton']) {
        const button = document.getElementById(id);
        if (button) button.disabled = !player.active;
    }

    // Paginatitel aanpassen
    document.title =
        `${fullName} | DCG Player Development`;

}


// Aantal records per speelster ophalen
async function getPlayerRecordCount(
    table,
    playerId,
    statuses = null
) {

    let query = supabaseClient
        .from(table)
        .select('id', {
            count: 'exact',
            head: true
        })
        .eq('player_id', playerId);

    if (statuses !== null) {

        query = query.in('status', statuses);

    }

    const { count, error } = await query;

    if (error) {
        throw error;
    }

    return count ?? 0;

}


// Statistieken van de speelster ophalen
async function loadPlayerStatistics(playerId) {

    try {

        const [
            evaluationCount,
            openGoalsCount,
            completedGoalsCount,
            homeworkCount
        ] = await Promise.all([

            getPlayerRecordCount(
                'evaluations',
                playerId
            ),

            getPlayerRecordCount(
                'development_goals',
                playerId,
                ['open', 'in_progress']
            ),

            getPlayerRecordCount(
                'development_goals',
                playerId,
                ['completed']
            ),

            getPlayerRecordCount(
                'homework',
                playerId
            )

        ]);


        // Statistiekkaarten vullen
        document.getElementById('evaluationCount')
            .textContent = evaluationCount;

        document.getElementById('openGoalsCount')
            .textContent = openGoalsCount;

        document.getElementById('completedGoalsCount')
            .textContent = completedGoalsCount;

        document.getElementById('homeworkCount')
            .textContent = homeworkCount;


    } catch (error) {

        console.error(
            'Spelersstatistieken ophalen mislukt:',
            error
        );

        const statisticIds = [
            'evaluationCount',
            'openGoalsCount',
            'completedGoalsCount',
            'homeworkCount'
        ];

        statisticIds.forEach(id => {

            document.getElementById(id)
                .textContent = '-';

        });

        showMessage(
            'De spelersstatistieken konden niet worden opgehaald.',
            'warning'
        );

    }

}

// Recente evaluaties ophalen
async function loadPlayerEvaluations(playerId) {

    const container = document.getElementById(
        'playerEvaluationsContainer'
    );

    container.innerHTML = `
        <div class="text-center py-4">
            <div class="spinner-border text-dcg"
                 role="status"></div>
            <p class="mt-3 mb-0">
                Evaluaties worden opgehaald...
            </p>
        </div>
    `;

    try {

        const { data, error } = await supabaseClient
            .from('evaluations')
            .select(`
                id,
                evaluation_date,
                strengths,
                improvement_points,
                development_blocks (
                    name
                )
            `)
            .eq('player_id', playerId)
            .order('evaluation_date', {
                ascending: false
            })
            .order('created_at', {
                ascending: false
            })
            .limit(5);

        if (error) {
            throw error;
        }

        renderPlayerEvaluations(data || []);

    } catch (error) {

        console.error(
            'Evaluaties ophalen mislukt:',
            error
        );

        container.innerHTML = `
            <div class="alert alert-warning mb-0">
                De evaluaties konden niet worden opgehaald.
            </div>
        `;

    }

}


// Evaluaties weergeven
function renderPlayerEvaluations(evaluations) {

    const container = document.getElementById(
        'playerEvaluationsContainer'
    );

    container.replaceChildren();


    const allLink = document.createElement('a');
    allLink.className = 'btn btn-outline-light mb-3';
    allLink.textContent = 'Alle evaluaties bekijken';
    allLink.href = 'evaluaties.html?' + new URLSearchParams({team: currentPlayer.team_id, player: currentPlayer.id});
    container.append(allLink);
    // Geen evaluaties beschikbaar
    if (evaluations.length === 0) {

        container.insertAdjacentHTML('beforeend', `
            <div class="empty-state">

                <i class="bi bi-clipboard-data"></i>

                <h6 class="text-white">
                    Nog geen evaluaties
                </h6>

                <p class="mb-0">
                    Voor deze speelster zijn nog geen
                    evaluaties geregistreerd.
                </p>

            </div>
        `);

        return;

    }


    // Evaluaties doorlopen
    evaluations.forEach((evaluation, index) => {

        const card = document.createElement('div');

        card.className = 'py-3';

        if (index > 0) {

            card.style.borderTop =
                '1px solid #30303c';

        }

        card.innerHTML = `

            <div class="d-flex align-items-center gap-3">

                <div style="
                    background: #442039;
                    color: #ec4899;
                    width: 45px;
                    height: 45px;
                    border-radius: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                ">

                    <i class="bi bi-clipboard-check fs-4"></i>

                </div>

                <div class="flex-grow-1">

                    <h6 class="evaluation-title mb-1"></h6>

                    <small class="evaluation-block"
                           style="color: #a1a1b0;">
                    </small>

                </div>

            </div>

            <div class="mt-3">

                <div class="profile-label">
                    Sterke punten
                </div>

                <p class="evaluation-strengths"
                   style="white-space: pre-wrap; overflow-wrap: anywhere;">
                </p>

                <div class="profile-label">
                    Verbeterpunten
                </div>

                <p class="evaluation-improvements mb-0"
                   style="white-space: pre-wrap; overflow-wrap: anywhere;">
                </p>

            </div>

        `;


        // Evaluatiedatum
        const date = evaluation.evaluation_date
            ? evaluation.evaluation_date
                .split('-').reverse().join('-')
            : '-';

        card.querySelector('.evaluation-title')
            .textContent = `Evaluatie ${date}`;


        // Ontwikkelblok
        card.querySelector('.evaluation-block')
            .textContent =
                evaluation.development_blocks?.name
                || 'Geen ontwikkelblok';


        // Sterke punten
        card.querySelector('.evaluation-strengths')
            .textContent =
                evaluation.strengths
                || 'Niet ingevuld';


        // Verbeterpunten
        card.querySelector('.evaluation-improvements')
            .textContent =
                evaluation.improvement_points
                || 'Niet ingevuld';


        const link = document.createElement('a');
        link.className = 'btn btn-dcg mt-3';
        link.textContent = 'Evaluatie bekijken';
        link.href = 'evaluatiedetail.html?id=' + encodeURIComponent(evaluation.id);
        card.append(link);
        container.appendChild(card);

    });

}


// Ontwikkeldoelen ophalen
async function loadPlayerGoals(playerId) {

    const container = document.getElementById(
        'playerGoalsContainer'
    );

    container.innerHTML = `
        <div class="text-center py-4">
            <div class="spinner-border text-dcg"
                 role="status"></div>
            <p class="mt-3 mb-0">
                Ontwikkeldoelen worden opgehaald...
            </p>
        </div>
    `;

    try {

        const { data, error } = await supabaseClient
            .from('development_goals')
            .select(`
                id,
                title,
                description,
                target_date,
                status,
                created_at
            `)
            .eq('player_id', playerId)
            .order('created_at', {
                ascending: false
            });

        if (error) {
            throw error;
        }

        renderPlayerGoals(data || []);

    } catch (error) {

        console.error(
            'Ontwikkeldoelen ophalen mislukt:',
            error
        );

        container.innerHTML = `
            <div class="alert alert-warning mb-0">
                De ontwikkeldoelen konden niet
                worden opgehaald.
            </div>
        `;

    }

}


// Ontwikkeldoelen weergeven
function renderPlayerGoals(goals) {

    const container = document.getElementById(
        'playerGoalsContainer'
    );

    container.replaceChildren();


    // Geen ontwikkeldoelen beschikbaar
    if (goals.length === 0) {

        container.innerHTML = `
            <div class="empty-state">

                <i class="bi bi-bullseye"></i>

                <h6 class="text-white">
                    Nog geen ontwikkeldoelen
                </h6>

                <p class="mb-0">
                    Voor deze speelster zijn nog geen
                    ontwikkeldoelen geregistreerd.
                </p>

            </div>
        `;

        return;

    }


    // Statusvolgorde
    const statusOrder = {
        open: 0,
        in_progress: 1,
        completed: 2
    };


    // Statusnamen en kleuren
    const statusConfig = {

        open: {
            label: 'Open',
            color: '#fbbf24'
        },

        in_progress: {
            label: 'In behandeling',
            color: '#60a5fa'
        },

        completed: {
            label: 'Afgerond',
            color: '#86efac'
        }

    };


    // Openstaande doelen boven afgeronde doelen
    const sortedGoals = [...goals].sort((a, b) => {

        return (
            (statusOrder[a.status] ?? 99) -
            (statusOrder[b.status] ?? 99)
        );

    });


    // Ontwikkeldoelen doorlopen
    sortedGoals.forEach((goal, index) => {

        const card = document.createElement('div');

        card.className = 'py-3';

        if (index > 0) {

            card.style.borderTop =
                '1px solid #30303c';

        }

        card.innerHTML = `

            <div class="d-flex align-items-start gap-3">

                <div style="
                    background: #442039;
                    color: #ec4899;
                    width: 45px;
                    height: 45px;
                    border-radius: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                ">

                    <i class="bi bi-bullseye fs-4"></i>

                </div>

                <div class="flex-grow-1"
                     style="min-width: 0;">

                    <h6 class="goal-title mb-2"
                        style="overflow-wrap: anywhere;">
                    </h6>

                    <small class="goal-status">
                    </small>

                </div>

            </div>

            <p class="goal-description mt-3 mb-3"
               style="
                   white-space: pre-wrap;
                   overflow-wrap: anywhere;
               ">
            </p>

            <div style="
                color: #a1a1b0;
                font-size: 13px;
            ">

                <i class="bi bi-calendar3 me-2"></i>

                <span class="goal-date"></span>

            </div>

        `;


        // Titel
        card.querySelector('.goal-title')
            .textContent = goal.title;


        // Omschrijving
        card.querySelector('.goal-description')
            .textContent =
                goal.description || 'Geen omschrijving';


        // Status
        const status = statusConfig[goal.status] || {
            label: 'Onbekend',
            color: '#a1a1b0'
        };

        const statusElement =
            card.querySelector('.goal-status');

        statusElement.textContent =
            '● ' + status.label;

        statusElement.style.color =
            status.color;


        // Streefdatum
        const targetDate = goal.target_date
            ? goal.target_date
                .split('-').reverse().join('-')
            : null;

        card.querySelector('.goal-date')
            .textContent = targetDate
                ? `Streefdatum: ${targetDate}`
                : 'Geen streefdatum';


        container.appendChild(card);

    });

}

// Huiswerkopdrachten ophalen
async function loadPlayerHomework(playerId) {

    const container = document.getElementById(
        'playerHomeworkContainer'
    );

    container.innerHTML = `
        <div class="text-center py-4">
            <div class="spinner-border text-dcg"
                 role="status"></div>
            <p class="mt-3 mb-0">
                Huiswerkopdrachten worden opgehaald...
            </p>
        </div>
    `;

    try {

        const { data, error } = await supabaseClient
            .from('homework')
            .select(`
                id,
                title,
                category,
                equipment,
                instructions,
                duration_minutes,
                coaching_tip,
                completed,
                created_at
            `)
            .eq('player_id', playerId)
            .order('completed', {
                ascending: true
            })
            .order('created_at', {
                ascending: false
            });

        if (error) {
            throw error;
        }

        renderPlayerHomework(data || []);

    } catch (error) {

        console.error(
            'Huiswerkopdrachten ophalen mislukt:',
            error
        );

        container.innerHTML = `
            <div class="alert alert-warning mb-0">
                De huiswerkopdrachten konden niet
                worden opgehaald.
            </div>
        `;

    }

}


// Huiswerkopdrachten weergeven
function renderPlayerHomework(homework) {

    const container = document.getElementById(
        'playerHomeworkContainer'
    );

    container.replaceChildren();


    // Geen huiswerkopdrachten beschikbaar
    if (homework.length === 0) {

        container.innerHTML = `
            <div class="empty-state">

                <i class="bi bi-journal-check"></i>

                <h6 class="text-white">
                    Nog geen huiswerkopdrachten
                </h6>

                <p class="mb-0">
                    Voor deze speelster zijn nog geen
                    huiswerkopdrachten geregistreerd.
                </p>

            </div>
        `;

        return;

    }


    // Huiswerkopdrachten doorlopen
    homework.forEach((assignment, index) => {

        const card = document.createElement('div');

        card.className = 'py-3';

        if (index > 0) {

            card.style.borderTop =
                '1px solid #30303c';

        }

        card.innerHTML = `

            <div class="d-flex align-items-start gap-3">

                <div style="
                    background: #442039;
                    color: #ec4899;
                    width: 45px;
                    height: 45px;
                    border-radius: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                ">

                    <i class="bi bi-journal-check fs-4"></i>

                </div>

                <div class="flex-grow-1"
                     style="min-width: 0;">

                    <h6 class="homework-title mb-2"
                        style="overflow-wrap: anywhere;">
                    </h6>

                    <small class="homework-status">
                    </small>

                </div>

            </div>


            <!-- Categorie en duur -->
            <div class="d-flex flex-wrap gap-3 mt-3"
                 style="
                     color: #a1a1b0;
                     font-size: 13px;
                 ">

                <div>

                    <i class="bi bi-tag text-dcg me-1"></i>

                    <span class="homework-category"></span>

                </div>

                <div>

                    <i class="bi bi-clock text-dcg me-1"></i>

                    <span class="homework-duration"></span>

                </div>

            </div>

            <hr class="my-3">


            <!-- Benodigdheden -->
            <div class="profile-label">
                Benodigdheden
            </div>

            <p class="homework-equipment"
               style="
                   white-space: pre-wrap;
                   overflow-wrap: anywhere;
               ">
            </p>


            <!-- Instructies -->
            <div class="profile-label">
                Instructies
            </div>

            <p class="homework-instructions"
               style="
                   white-space: pre-wrap;
                   overflow-wrap: anywhere;
               ">
            </p>


            <!-- Coachingstip -->
            <div class="homework-tip-container"
                 style="
                     background: #302332;
                     border-radius: 10px;
                     padding: 14px;
                 ">

                <div class="text-dcg fw-semibold mb-2">

                    <i class="bi bi-lightbulb me-1"></i>

                    Coachingstip

                </div>

                <p class="homework-tip mb-0"
                   style="
                       white-space: pre-wrap;
                       overflow-wrap: anywhere;
                   ">
                </p>

            </div>

        `;


        // Titel
        card.querySelector('.homework-title')
            .textContent = assignment.title;


        // Status
        const status =
            card.querySelector('.homework-status');

        status.textContent = assignment.completed
            ? '● Afgerond'
            : '● Open';

        status.style.color = assignment.completed
            ? '#86efac'
            : '#fbbf24';


        // Categorie
        card.querySelector('.homework-category')
            .textContent =
                assignment.category || 'Geen categorie';


        // Tijdsduur
        card.querySelector('.homework-duration')
            .textContent =
                assignment.duration_minutes != null
                    ? `${assignment.duration_minutes} minuten`
                    : 'Geen tijdsduur';


        // Benodigdheden
        card.querySelector('.homework-equipment')
            .textContent =
                assignment.equipment || 'Niet opgegeven';


        // Instructies
        card.querySelector('.homework-instructions')
            .textContent =
                assignment.instructions || 'Geen instructies';


        // Coachingstip
        if (assignment.coaching_tip) {

            card.querySelector('.homework-tip')
                .textContent = assignment.coaching_tip;

        } else {

            card.querySelector('.homework-tip-container')
                .hidden = true;

        }


        const link=document.createElement('a');link.className='btn btn-outline-light btn-sm mt-2';link.textContent='Huiswerk bekijken';link.href='huiswerk.html?from=player&player='+encodeURIComponent(currentPlayer.id)+'&homework='+encodeURIComponent(assignment.id);card.append(link);
        container.appendChild(card);

    });

}

// Wijzigingsformulier initialiseren.
function initializeEditPlayerForm() {
    if (!canManagePlayerProfile()) return;
    const modal = document.getElementById('editPlayerModal');
    const form = document.getElementById('editPlayerForm');
    const button = document.getElementById('editPlayerButton');
    const save = document.getElementById('saveEditedPlayerButton');
    const field = name => document.getElementById('editPlayer' + name);
    const note = Array.from(form.querySelectorAll('p')).find(p => p.textContent.includes('Opslaan wordt in een volgende bouwstap'));
    const fields = {FirstName:'first_name', LastName:'last_name', BirthDate:'birth_date', ShirtNumber:'shirt_number', Position:'position', PreferredFoot:'preferred_foot', Role:'player_role', Active:'active'};
    let original = null;
    let saving = false;
    function message(text, error = false) {
        if (note) { note.textContent = text; note.style.color = error ? '#fca5a5' : '#a1a1b0'; note.setAttribute('role','status'); }
    }
    function read() {
        const value = name => field(name).value.trim();
        return {first_name:value('FirstName'), last_name:value('LastName') || null, birth_date:value('BirthDate') || null, shirt_number:value('ShirtNumber') === '' ? null : Number(value('ShirtNumber')), position:value('Position') || null, preferred_foot:value('PreferredFoot') || null, player_role:value('Role') || null, active:field('Active').checked};
    }
    function validate() {
        const data = read();
        const allowed = (v, options) => v === null || options.includes(v);
        let error = '';
        if (!data.first_name || data.first_name.length > 100) error = 'Vul een voornaam van maximaal 100 tekens in.';
        else if (data.last_name && data.last_name.length > 100) error = 'De achternaam mag maximaal 100 tekens bevatten.';
        else if (data.birth_date && data.birth_date > field('BirthDate').max) error = 'De geboortedatum mag niet in de toekomst liggen.';
        else if (data.shirt_number !== null && (!Number.isInteger(data.shirt_number) || data.shirt_number < 1 || data.shirt_number > 99)) error = 'Kies een geheel rugnummer tussen 1 en 99.';
        else if (!allowed(data.position,['Keeper','Verdediging','Middenveld','Aanval']) || !allowed(data.preferred_foot,['Links','Rechts','Beide']) || !allowed(data.player_role,['Basisspeelster','Wisselspeelster','Aanvoerder','Vice-aanvoerder'])) error = 'Kies een geldige voetbaloptie.';
        else if (!form.checkValidity()) error = 'Controleer de ingevulde velden.';
        const changed = original !== null && Object.keys(data).some(key => data[key] !== original[key]);
        if (!canManagePlayerProfile()) error = 'Je hebt geen beheerrechten meer voor deze speelster.';
        save.disabled = saving || !!error || !changed;
        message(error || (changed ? 'Je kunt de wijzigingen opslaan.' : 'Er zijn nog geen wijzigingen.'), !!error);
        return !error && changed;
    }
    modal.addEventListener('show.bs.modal', event => {
        if (!canManagePlayerProfile() || saving) { event.preventDefault(); return; }
        form.reset();
        for (const [name,key] of Object.entries(fields)) {
            if (name === 'Active') field(name).checked = currentPlayer[key] === true;
            else field(name).value = currentPlayer[key] ?? '';
        }
        field('Name').textContent = [currentPlayer.first_name,currentPlayer.last_name].filter(Boolean).join(' ');
        field('Initials').textContent = ((currentPlayer.first_name?.charAt(0)||'')+(currentPlayer.last_name?.charAt(0)||'')).toUpperCase();
        field('Team').textContent = [currentPlayer.teams?.name,currentPlayer.teams?.season].filter(Boolean).join(' · ') || '-';
        const now = new Date();
        field('BirthDate').max = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
        original = read();
        validate();
    });
    form.addEventListener('input', () => { if (!saving) validate(); });
    form.addEventListener('change', () => { if (!saving) validate(); });
    modal.addEventListener('hide.bs.modal', event => { if (saving) event.preventDefault(); });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (saving || !canManagePlayerProfile() || !validate()) return;
        const data = read();
        const id = currentPlayer.id;
        saving = true;
        save.disabled = true;
        const controls = Array.from(form.querySelectorAll('input, select, button')).filter(el => el !== save);
        const previous = controls.map(el => el.disabled);
        controls.forEach(el => el.disabled = true);
        message('Wijzigingen worden opgeslagen...');
        let success = false;
        try {
            if (!await requireAuth()) return;
            await assertCanManagePlayerProfile(currentPlayer.team_id);
            const {data: updated, error} = await supabaseClient.from('players').update(data).eq('id',id).select('id,team_id,first_name,last_name,birth_date,shirt_number,position,preferred_foot,player_role,active').single();
            if (error) throw error;
            currentPlayer = {...currentPlayer,...updated};
            renderPlayerProfile(currentPlayer);
        const reportButton=document.getElementById('createReportButton');if(reportButton){reportButton.disabled=false;reportButton.onclick=()=>location.href='rapporten.html?team='+encodeURIComponent(currentPlayer.team_id)+'&player='+encodeURIComponent(currentPlayer.id);}
            success = true;
            original = read();
        } catch (error) {
            console.error('Speelster wijzigen mislukt:', error);
            message('Opslaan mislukt. Controleer je verbinding en toegangsrechten en probeer opnieuw.', true);
        } finally {
            saving = false;
            controls.forEach((el,i) => el.disabled = previous[i]);
            save.disabled = success || !canManagePlayerProfile() || !form.checkValidity();
        }
        if (success) {
            bootstrap.Modal.getOrCreateInstance(modal).hide();
            await loadPlayerStatistics(id);
            showMessage('De spelersgegevens zijn opgeslagen.');
        }
    });
    button.disabled = false;
}

// Gekoppelde gegevens exact tellen; onbekende aantallen blokkeren verwijderen.
async function getPlayerDeletionCounts(playerId) {
    const tables = ['evaluations', 'development_goals', 'homework'];
    return Promise.all(tables.map(async table => {
        const { count, error } = await supabaseClient.from(table)
            .select('id', { count: 'exact', head: true })
            .eq('player_id', playerId);
        if (error) throw error;
        if (!Number.isInteger(count) || count < 0) throw new Error('Onbekend aantal');
        return count;
    }));
}

// Verwijderformulier met veiligheidscontrole en DELETE.
function initializeDeletePlayerForm() {
    if (!canManagePlayerProfile()) return;
    const modal = document.getElementById('deletePlayerModal');
    const form = document.getElementById('deletePlayerForm');
    const button = document.getElementById('deletePlayerButton');
    const confirmation = document.getElementById('deletePlayerConfirmation');
    const confirmButton = document.getElementById('confirmDeletePlayerButton');
    const safety = document.getElementById('deletePlayerSafetyMessage');
    const message = document.getElementById('deletePlayerMessage');
    const counters = ['deleteEvaluationCount', 'deleteGoalCount', 'deleteHomeworkCount'].map(id => document.getElementById(id));
    let generation = 0;
    let eligible = false;
    let deleting = false;
    let selected = null;
    let expectedName = '';
    function validate() {
        confirmButton.disabled = deleting || !canManagePlayerProfile() || !eligible || !selected || confirmation.value !== expectedName;
    }
    confirmation.addEventListener('input', validate);
    function status(text, type) {
        safety.className = 'alert alert-' + type;
        safety.textContent = text;
    }
    modal.addEventListener('show.bs.modal', async event => {
        if (!canManagePlayerProfile() || deleting) { event.preventDefault(); return; }
        const token = ++generation;
        const player = currentPlayer;
        selected = player;
        eligible = false;
        form.reset();
        const name = [player.first_name, player.last_name].filter(Boolean).join(' ');
        document.getElementById('deletePlayerName').textContent = name;
        document.getElementById('deletePlayerInitials').textContent = ((player.first_name?.charAt(0) || '') + (player.last_name?.charAt(0) || '')).toUpperCase();
        document.getElementById('deletePlayerTeam').textContent = [player.teams?.name, player.teams?.season].filter(Boolean).join(' · ') || '-';
        expectedName = name;
        confirmation.placeholder = name;
        confirmation.disabled = true;
        confirmButton.disabled = true;
        message.textContent = '';
        counters.forEach(el => el.textContent = '-');
        status('Gekoppelde gegevens worden gecontroleerd...', 'info');
        try {
            if (!await requireAuth()) return;
            await assertCanManagePlayerProfile(player.team_id);
            const counts = await getPlayerDeletionCounts(player.id);
            if (token !== generation) return;
            counters.forEach((el, i) => el.textContent = counts[i]);
            if (counts.some(n => n > 0)) {
                status('Verwijderen is niet toegestaan: deze speelster heeft gekoppelde gegevens. Zet haar eventueel op inactief om de geschiedenis te behouden.', 'danger');
            } else {
                status('Geen gekoppelde gegevens gevonden. Deze speelster komt in aanmerking voor verwijdering.', 'success');
                confirmation.disabled = false;
                eligible = true;
                message.textContent = 'Typ de volledige naam. Verwijderen kan niet ongedaan worden gemaakt.';
                validate();
            }
        } catch (error) {
            if (token !== generation) return;
            console.error('Verwijdercontrole mislukt:', error);
            status('De veiligheidscontrole is mislukt. Verwijderen is geblokkeerd. Sluit het formulier en probeer opnieuw.', 'danger');
        }
    });
    modal.addEventListener('hide.bs.modal', event => {
        if (deleting) { event.preventDefault(); return; }
        eligible = false;
        selected = null;
        generation++;
        confirmation.disabled = true;
        confirmButton.disabled = true;
    });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (deleting || !canManagePlayerProfile() || !eligible || !selected || confirmation.value !== expectedName) return;
        const player = selected;
        deleting = true;
        eligible = false;
        confirmation.disabled = true;
        validate();
        const closeButtons = [...modal.querySelectorAll('[data-bs-dismiss="modal"]')];
        closeButtons.forEach(el => el.disabled = true);
        status('Veiligheidscontrole wordt opnieuw uitgevoerd...', 'info');
        message.textContent = '';
        let success = false;
        try {
            if (!await requireAuth()) return;
            const fresh = await loadPlayerProfile(player.id);
            if (!fresh || fresh.team_id !== player.team_id ||
                [fresh.first_name, fresh.last_name].filter(Boolean).join(' ') !== expectedName) {
                throw new Error('Profiel gewijzigd of niet toegankelijk');
            }
            await assertCanManagePlayerProfile(fresh.team_id);
            const counts = await getPlayerDeletionCounts(player.id);
            counters.forEach((el, i) => el.textContent = counts[i]);
            if (counts.some(n => n > 0)) {
                status('Verwijderen geblokkeerd: er zijn gekoppelde gegevens. Zet de speelster eventueel op inactief.', 'danger');
                return;
            }
            let query = supabaseClient.from('players').delete().eq('id', player.id).eq('first_name', fresh.first_name);
            query = fresh.last_name === null ? query.is('last_name', null) : query.eq('last_name', fresh.last_name);
            const { data, error } = await query.select('id').single();
            if (error) throw error;
            if (data?.id !== player.id) throw new Error('Verwijdering niet bevestigd');
            success = true;
            status('Speelster verwijderd. Je gaat terug naar het overzicht...', 'success');
            window.location.replace('spelers.html');
        } catch (error) {
            console.error('Speelster verwijderen mislukt:', error);
            status(error.code === '23503' ? 'Verwijderen geblokkeerd: er zijn gekoppelde gegevens.' : 'Verwijdering kon niet worden bevestigd. Sluit het formulier en vernieuw het overzicht om de actuele status te controleren.', 'danger');
        } finally {
            if (!success) {
                deleting = false;
                closeButtons.forEach(el => el.disabled = false);
                validate();
            }
        }
    });
    button.disabled = false;
}

// Foutmelding weergeven
function showPlayerProfileError(message) {

    currentPlayerTeamRole = null;
    currentPlayer = null;
    refreshPlayerProfileActions();

    document.getElementById('playerLoading')
        .hidden = true;

    document.getElementById('playerContent')
        .hidden = true;

    showMessage(message, 'warning');

}


// Spelersprofiel initialiseren
document.addEventListener('DOMContentLoaded', async () => {

    // Ook programmatisch openen van de beheerformulieren blokkeren
    // zolang de rol niet geschikt is of niet is bevestigd.
    for (const id of ['editPlayerModal', 'deletePlayerModal']) {
        document.getElementById(id).addEventListener('show.bs.modal', event => {
            if (!canManagePlayerProfile()) event.preventDefault();
        });
    }
    for (const id of ['editPlayerForm', 'deletePlayerForm']) {
        document.getElementById(id).addEventListener('submit', event => {
            if (!canManagePlayerProfile()) event.preventDefault();
        });
    }

    try {

        const user = await requireAuth();

        if (!user) {
            return;
        }


        // Spelers-ID controleren
        const playerId = getPlayerId();

        if (!playerId) {

            showPlayerProfileError(
                'Er is geen speelster geselecteerd. ' +
                'Ga terug naar het speelstersoverzicht.'
            );

            return;

        }

        if (!isValidPlayerId(playerId)) {

            showPlayerProfileError(
                'Het opgegeven spelers-ID is ongeldig.'
            );

            return;

        }


        // Spelersgegevens ophalen
        currentPlayer = await loadPlayerProfile(playerId);

        if (!currentPlayer) {

            showPlayerProfileError(
                'Deze speelster is niet gevonden ' +
                'of je hebt geen toegang tot dit profiel.'
            );

            return;

        }


        // De trainerrol wordt bevestigd voordat het profiel zichtbaar wordt.
        currentPlayerTeamRole = await fetchPlayerProfileTeamRole(currentPlayer.team_id);
        refreshPlayerProfileActions();

        // Profiel vullen
        renderPlayerProfile(currentPlayer);
        const reportButton=document.getElementById('createReportButton');if(reportButton){reportButton.disabled=false;reportButton.onclick=()=>location.href='rapporten.html?team='+encodeURIComponent(currentPlayer.team_id)+'&player='+encodeURIComponent(currentPlayer.id);}
        const goalButton=document.getElementById('addGoalButton');
        goalButton.disabled=!currentPlayer.active;
        goalButton.onclick=()=>location.href='ontwikkeldoelen.html?from=player&new=1&player='+encodeURIComponent(playerId);
        const manageGoals=document.createElement('a');
        manageGoals.className='btn btn-outline-light btn-sm mb-3';
        manageGoals.textContent='Alle ontwikkeldoelen beheren';
        manageGoals.href='ontwikkeldoelen.html?from=player&player='+encodeURIComponent(playerId);
        document.getElementById('playerGoalsContainer').before(manageGoals);
        const hw=document.getElementById('addHomeworkButton');hw.disabled=!currentPlayer.active;hw.onclick=()=>location.href='huiswerk.html?from=player&new=1&player='+encodeURIComponent(playerId);
        const manageHomework=document.createElement('a');manageHomework.className='btn btn-outline-light btn-sm mb-3';manageHomework.textContent='Alle huiswerkopdrachten beheren';manageHomework.href='huiswerk.html?from=player&player='+encodeURIComponent(playerId);document.getElementById('playerHomeworkContainer').before(manageHomework);
        if (canManagePlayerProfile()) {
            initializeEditPlayerForm();
            initializeDeletePlayerForm();
        }


        // Laadscherm verbergen
        document.getElementById('playerLoading')
            .hidden = true;


        // Profiel zichtbaar maken
        document.getElementById('playerContent')
            .hidden = false;
// Alle profielonderdelen ophalen
await Promise.all([

    loadPlayerStatistics(playerId),

    loadPlayerEvaluations(playerId),

    loadPlayerGoals(playerId),

    loadPlayerHomework(playerId),
    loadPlayerCharts(currentPlayer)

]);


    } catch (error) {

        console.error(
            'Spelersprofiel laden mislukt:',
            error
        );

        showPlayerProfileError(
            'Het spelersprofiel kon niet worden geladen.'
        );

    }

});
async function loadPlayerCharts(player) {

function node(tag,cls,text){const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;}
const date=d=>d?d.split('-').reverse().join('-'):'—';
let radarCanvas=null, historyCanvas=null;
async function loadRadar(player){
  const root=document.getElementById('playerChartsContainer');
  if(radarCanvas && window.DCGCharts) window.DCGCharts.destroy(radarCanvas);
  radarCanvas=null;
  if(historyCanvas && window.DCGCharts) window.DCGCharts.destroy(historyCanvas);
  historyCanvas=null;
  root.textContent=player?'Grafieken laden…':'Selecteer een speelster.';
  if(!player)return;
  try{
    const api=window.DCGCharts;
    if(!api || !window.Chart)throw new Error('Grafiekmodule niet geladen.');
    const model=await api.load(player.id);

    if(!model.evaluations.length || !model.scores.length){root.textContent='Nog geen evaluaties met scores.';return;}
    root.replaceChildren();
    root.append(node('h6','fw-bold','Ontwikkelprofiel'),node('p','text-muted small','Vergelijk evaluaties per ontwikkelblok. De grafiekselectie staat los van het filter voor evaluatiegeschiedenis. Ontbrekende scores worden niet ingevuld.'));
    const category=document.createElement('select');category.className='form-select mb-3';category.setAttribute('aria-label','Categorie grafiek');
    category.append(new Option('Alle criteria',''));
    const categories=[...new Set(model.criteria.filter(c=>c.active||model.scores.some(s=>s.criterion_id===c.id)).map(c=>c.category).filter(Boolean))];
    categories.forEach(c=>category.append(new Option(c,c)));
    root.append(category);
    const controls=node('div','d-flex flex-column gap-2 mb-3','');root.append(controls);
    const choices=[];
    const latest=api.latestPerBlock(model);
    const groups=[...model.blocks.map(b=>({id:b.id,name:b.name})),{id:null,name:'Zonder ontwikkelblok'}];
    for(const group of groups){
      const evals=model.evaluations.filter(e=>(e.block_id??null)===group.id);if(!evals.length)continue;
      const row=node('div','border rounded p-2','');const label=node('label','d-flex align-items-center gap-2 mb-2','');
      const check=document.createElement('input');check.type='checkbox';check.className='form-check-input mt-0';check.checked=true;label.append(check,document.createTextNode(group.name));
      const select=document.createElement('select');select.className='form-select form-select-sm';select.setAttribute('aria-label','Evaluatie '+group.name);
      evals.slice().reverse().forEach((e,i)=>select.append(new Option(date(e.evaluation_date)+(i===0?' (laatste)':''),e.id)));
      select.value=latest.find(e=>(e.block_id??null)===group.id)?.id||evals[evals.length-1].id;
      row.append(label,select);controls.append(row);choices.push({check,select});
    }
    const status=node('p','text-muted small','');status.setAttribute('role','status');root.append(status);
    const wrap=node('div','mx-auto w-100','');wrap.style.maxWidth='850px';const canvas=document.createElement('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Radargrafiek individuele evaluatiescores');wrap.append(canvas);root.append(wrap);radarCanvas=canvas;
    function draw(){
      const ids=choices.filter(c=>c.check.checked).map(c=>c.select.value);
      const data=api.radarData(model,ids,category.value||null);
      api.destroy(canvas);
      const hasScores=data.datasets.some(d=>d.data.some(v=>v!==null));
      wrap.hidden=!ids.length||!data.labels.length||!hasScores;
      status.textContent=wrap.hidden?'Geen scores voor deze selectie.':'Scores 1–5 · '+ids.length+' geselecteerde evaluatie(s).';
      if(!wrap.hidden)try{api.render(canvas,'radar',data);}catch(err){wrap.hidden=true;status.textContent='Grafiek kon niet worden weergegeven.';console.error(err);}
    }
    category.addEventListener('change',draw);choices.forEach(c=>{c.check.addEventListener('change',draw);c.select.addEventListener('change',draw);});draw();
    const history=node('section','border-top mt-4 pt-3','');root.append(history);
    history.append(node('h6','fw-bold','Historische ontwikkeling per criterium'),node('p','text-muted small','Alle evaluaties van deze speelster, onafhankelijk van de radarselectie. Niet beoordeelde criteria blijven leeg.'));
    const eligible=model.criteria.filter(c=>c.active||model.scores.some(s=>s.criterion_id===c.id));
    const picker=document.createElement('select');picker.className='form-select mb-3';picker.setAttribute('aria-label','Criterium historie');
    eligible.forEach(c=>picker.append(new Option(c.name+(c.active?'':' (inactief)'),c.id)));history.append(picker);
    const hint=node('p','text-muted small','');history.append(hint);
    const lineWrap=node('div','mx-auto w-100','');lineWrap.style.maxWidth='850px';const line=document.createElement('canvas');line.setAttribute('role','img');line.setAttribute('aria-label','Historische scores per criterium');lineWrap.append(line);history.append(lineWrap);historyCanvas=line;
    const tableSection=node('section','border-top mt-4 pt-3','');root.append(tableSection);
    tableSection.append(node('h6','fw-bold','Ontwikkelingstabel per criterium'),node('p','text-muted small','Eerste en laatste beschikbare score over alle evaluaties. Verschil alleen bij minstens twee scores.'));
    const tableWrap=node('div','table-responsive','');const table=node('table','table table-dark table-striped align-middle','');tableWrap.append(table);tableSection.append(tableWrap);
    const head=document.createElement('thead'), hr=document.createElement('tr');for(const name of ['Criterium','Eerste score','Laatste score','Verschil','Metingen']){const th=node('th','',name);th.scope='col';hr.append(th);}head.append(hr);table.append(head);const tbody=document.createElement('tbody');table.append(tbody);
    for(const c of eligible){const values=api.historyData(model,c.id).datasets[0].data.filter(v=>v!==null);const first=values[0],last=values[values.length-1],delta=values.length>=2?last-first:null;const tr=document.createElement('tr');const th=node('th','',c.name+(c.active?'':' (inactief)'));th.scope='row';tr.append(th,node('td','',first??'—'),node('td','',last??'—'),node('td',delta>0?'text-success':delta<0?'text-danger':'',delta===null?'—':delta>0?'+'+delta:String(delta)),node('td','',values.length));tbody.append(tr);}
    function drawHistory(){const data=api.historyData(model,picker.value);const values=data.datasets[0].data.filter(v=>v!==null);api.destroy(line);lineWrap.hidden=!values.length;hint.textContent=values.length?'Eerste score: '+values[0]+' · Laatste score: '+values[values.length-1]+' · Verschil: '+(values.length<2?'—':(values[values.length-1]-values[0]>0?'+':'')+(values[values.length-1]-values[0])):'Nog geen scores voor dit criterium.';if(values.length)try{api.render(line,'line',data);}catch(err){lineWrap.hidden=true;hint.textContent='Lijngrafiek kon niet worden weergegeven.';console.error(err);}}
    picker.addEventListener('change',drawHistory);drawHistory();

  }catch(err){{root.textContent='Grafieken konden niet worden geladen. Vernieuw de pagina.';console.error(err);}}
}

await loadRadar(player);
}
