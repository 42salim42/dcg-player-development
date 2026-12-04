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


    // Opslaanknop activeren
    saveButton.disabled = false;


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


        // Controleren of het team beschikbaar is
        if (!availableTeams.some(team => team.id === teamId)) {

            showPlayerMessage(
                'Het geselecteerde team is niet beschikbaar.'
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

            saveButton.disabled = false;

            saveButton.innerHTML = `
                <i class="bi bi-floppy me-1"></i>
                Speelster opslaan
            `;

        }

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
