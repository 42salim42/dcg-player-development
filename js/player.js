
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


        // Laadscherm verbergen
        document.getElementById('playerLoading')
            .hidden = true;


        // Profiel zichtbaar maken
        document.getElementById('playerContent')
            .hidden = false;
        // Statistieken ophalen
        await loadPlayerStatistics(playerId);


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
