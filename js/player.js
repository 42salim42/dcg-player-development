
// DCG Player Development
// Individueel spelersprofiel

let currentPlayer = null;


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


    // Geen evaluaties beschikbaar
    if (evaluations.length === 0) {

        container.innerHTML = `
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
        `;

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


        container.appendChild(card);

    });

}

// Wijzigingsformulier initialiseren (nog zonder database-update)
function initializeEditPlayerForm() {
    const modal = document.getElementById('editPlayerModal');
    const form = document.getElementById('editPlayerForm');
    const button = document.getElementById('editPlayerButton');
    form.addEventListener('submit', event => event.preventDefault());
    modal.addEventListener('show.bs.modal', event => {
        if (!currentPlayer) { event.preventDefault(); return; }
        form.reset();
        const player = currentPlayer;
        const values = {
            FirstName: player.first_name,
            LastName: player.last_name,
            BirthDate: player.birth_date,
            ShirtNumber: player.shirt_number,
            Position: player.position,
            PreferredFoot: player.preferred_foot,
            Role: player.player_role
        };
        for (const [key, value] of Object.entries(values)) {
            document.getElementById('editPlayer' + key).value = value ?? '';
        }
        document.getElementById('editPlayerActive').checked = player.active === true;
        document.getElementById('editPlayerName').textContent = [player.first_name, player.last_name].filter(Boolean).join(' ');
        document.getElementById('editPlayerInitials').textContent = ((player.first_name?.charAt(0) || '') + (player.last_name?.charAt(0) || '')).toUpperCase();
        document.getElementById('editPlayerTeam').textContent = [player.teams?.name, player.teams?.season].filter(Boolean).join(' · ') || '-';
        const now = new Date();
        document.getElementById('editPlayerBirthDate').max = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    });
    button.disabled = false;
}

// Foutmelding weergeven
function showPlayerProfileError(message) {

    document.getElementById('playerLoading')
        .hidden = true;

    document.getElementById('playerContent')
        .hidden = true;

    showMessage(message, 'warning');

}


// Spelersprofiel initialiseren
document.addEventListener('DOMContentLoaded', async () => {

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


        // Profiel vullen
        renderPlayerProfile(currentPlayer);
        initializeEditPlayerForm();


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

    loadPlayerHomework(playerId)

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
