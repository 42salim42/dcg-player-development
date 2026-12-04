// DCG Player Development
// Speelstersbeheer

let availableTeams = [];


// Teams ophalen uit Supabase
async function loadPlayerTeams(user) {

    const teamFilter =
        document.getElementById('teamFilter');

    const playerTeam =
        document.getElementById('playerTeam');

    const addPlayerButton =
        document.getElementById('addPlayerButton');

    addPlayerButton.disabled = true;

    try {

        const { data, error } = await supabaseClient
            .from('teams')
            .select('id, name, season')
            .eq('trainer_id', user.id)
            .order('name', { ascending: true });

        if (error) {
            throw error;
        }

        availableTeams = data || [];

        // Keuzelijsten leegmaken
        teamFilter.replaceChildren(
            new Option('Alle teams', '')
        );

        playerTeam.replaceChildren(
            new Option('Selecteer een team', '')
        );

        // Teams toevoegen aan beide keuzelijsten
        availableTeams.forEach(team => {

            const label =
                `${team.name} - ${team.season}`;

            teamFilter.add(
                new Option(label, team.id)
            );

            playerTeam.add(
                new Option(label, team.id)
            );

        });

        if (availableTeams.length === 0) {

            showMessage(
                'Maak eerst een team aan voordat je speelsters toevoegt.',
                'warning'
            );

            teamFilter.disabled = true;

            return;

        }

        // Bij één team automatisch selecteren
        if (availableTeams.length === 1) {

            teamFilter.value = availableTeams[0].id;

            playerTeam.value = availableTeams[0].id;

        }

        teamFilter.disabled = false;

        addPlayerButton.disabled = false;

    } catch (error) {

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

    modalElement.addEventListener('show.bs.modal', () => {

        form.reset();

        document.getElementById('addPlayerMessage')
            .replaceChildren();

        const selectedTeam =
            document.getElementById('teamFilter').value;

        const playerTeam =
            document.getElementById('playerTeam');

        if (selectedTeam) {

            playerTeam.value = selectedTeam;

        } else if (availableTeams.length === 1) {

            playerTeam.value = availableTeams[0].id;

        }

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

        await loadPlayerTeams(user);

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
