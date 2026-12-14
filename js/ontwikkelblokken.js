'use strict';

let availableBlockTeams = [];

function blockElement(id) {
    return document.getElementById(id);
}

function updateBlockTeamSelection() {
    const selected = blockElement('teamSelect').value;
    blockElement('addBlockButton').disabled = !availableBlockTeams.some(team => team.id === selected);
    blockElement('blockTeam').value = selected;
}

async function loadBlockTeams(user) {
    const { data, error } = await supabaseClient.from('teams')
        .select('id,name,season').eq('trainer_id', user.id).order('name');
    if (error) throw error;
    availableBlockTeams = data || [];
    for (const id of ['teamSelect', 'blockTeam']) {
        const select = blockElement(id);
        select.replaceChildren(new Option('Selecteer een team', ''));
        for (const team of availableBlockTeams) {
            select.add(new Option(`${team.name} – ${team.season}`, team.id));
        }
        select.disabled = availableBlockTeams.length === 0;
    }
    const requested = new URLSearchParams(location.search).get('team');
    if (availableBlockTeams.some(team => team.id === requested)) {
        blockElement('teamSelect').value = requested;
    } else if (availableBlockTeams.length === 1) {
        blockElement('teamSelect').value = availableBlockTeams[0].id;
    }
    updateBlockTeamSelection();
    if (!availableBlockTeams.length) showMessage('Maak eerst een team aan via het dashboard.', 'info');
}

function updateBlockDuration() {
    const start = blockElement('blockStartDate');
    const end = blockElement('blockEndDate');
    const duration = blockElement('blockDuration');
    end.min = start.value;
    end.setCustomValidity('');
    duration.classList.remove('text-danger');
    duration.classList.add('text-pink');
    if (!start.value || !end.value) {
        duration.textContent = 'Selecteer beide datums.';
    } else if (end.value < start.value) {
        end.setCustomValidity('De einddatum mag niet vóór de begindatum liggen.');
        duration.classList.remove('text-pink');
        duration.classList.add('text-danger');
        duration.textContent = end.validationMessage;
    } else {
        const days = Math.round((end.valueAsNumber - start.valueAsNumber) / 86400000) + 1;
        duration.textContent = `Duur ontwikkelblok: ${days} ${days === 1 ? 'dag' : 'dagen'}`;
    }
}

function initializeBlockForm() {
    blockElement('teamSelect').addEventListener('change', updateBlockTeamSelection);
    blockElement('addBlockModal').addEventListener('show.bs.modal', () => {
        blockElement('addBlockForm').reset();
        blockElement('addBlockMessage').replaceChildren();
        blockElement('blockTeam').value = blockElement('teamSelect').value;
        blockElement('blockActive').checked = true;
        blockElement('saveBlockButton').disabled = true;
        updateBlockDuration();
    });
    blockElement('addBlockModal').addEventListener('shown.bs.modal', () => blockElement('blockName').focus());
    for (const id of ['blockStartDate', 'blockEndDate']) {
        blockElement(id).addEventListener('input', updateBlockDuration);
        blockElement(id).addEventListener('change', updateBlockDuration);
    }
    blockElement('addBlockForm').addEventListener('submit', event => event.preventDefault());
}

document.addEventListener('DOMContentLoaded', async () => {
    try {
        const user = await requireAuth();
        if (!user) return;
        initializeBlockForm();
        await loadBlockTeams(user);
    } catch (error) {
        console.error('Ontwikkelblokken initialiseren:', error);
        showMessage('De teams konden niet worden geladen. Probeer de pagina opnieuw te laden.', 'danger');
    }
});

