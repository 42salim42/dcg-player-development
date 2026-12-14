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
        blockElement('saveBlockButton').disabled = false;
        updateBlockDuration();
    });
    blockElement('addBlockModal').addEventListener('shown.bs.modal', () => blockElement('blockName').focus());
    for (const id of ['blockStartDate', 'blockEndDate']) {
        blockElement(id).addEventListener('input', updateBlockDuration);
        blockElement(id).addEventListener('change', updateBlockDuration);
    }
    initializeBlockSave();
}


function initializeBlockSave() {
    const form = blockElement('addBlockForm');
    const modal = blockElement('addBlockModal');
    const button = blockElement('saveBlockButton');
    const message = blockElement('addBlockMessage');
    let saving = false;
    function errorMessage(text) {
        const alert = document.createElement('div');
        alert.className = 'alert alert-danger';
        alert.textContent = text;
        message.replaceChildren(alert);
    }
    modal.addEventListener('hide.bs.modal', event => {
        if (saving) event.preventDefault();
    });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (saving) return;
        message.replaceChildren();
        updateBlockDuration();
        const teamId = blockElement('blockTeam').value;
        const name = blockElement('blockName').value.trim();
        const start = blockElement('blockStartDate').value;
        const end = blockElement('blockEndDate').value;
        if (!availableBlockTeams.some(team => team.id === teamId)) {
            errorMessage('Selecteer een geldig eigen team.'); return;
        }
        if (!name || name.length > 100) {
            errorMessage('Vul een naam van 1 tot 100 tekens in.'); return;
        }
        if (!start || !end || end < start || !form.reportValidity()) {
            errorMessage('Controleer de begin- en einddatum.'); return;
        }
        const active = blockElement('blockActive').checked;
        saving = true;
        const controls = Array.from(form.elements);
        const previous = controls.map(control => control.disabled);
        controls.forEach(control => control.disabled = true);
        button.textContent = 'Opslaan...';
        let saved = false;
        try {
            const { error } = await supabaseClient.from('development_blocks').insert({
                team_id: teamId, name, start_date: start, end_date: end, active
            });
            if (error) throw error;
            saved = true;
        } catch (error) {
            console.error('Ontwikkelblok opslaan:', error);
            if (error.code === '23505') errorMessage('Een ontwikkelblok met deze naam bestaat al binnen dit team.');
            else if (error.code === '42501') errorMessage('Je hebt geen toestemming om dit ontwikkelblok op te slaan.');
            else if (['23514', '23502', '23503'].includes(error.code)) errorMessage('Controleer de ingevoerde gegevens.');
            else errorMessage('Opslaan kon niet worden bevestigd. Controleer de database voordat je opnieuw probeert.');
        } finally {
            saving = false;
            controls.forEach((control, index) => control.disabled = previous[index]);
            button.textContent = 'Opslaan';
        }
        if (saved) {
            blockElement('teamSelect').value = teamId;
            updateBlockTeamSelection();
            bootstrap.Modal.getOrCreateInstance(modal).hide();
            showMessage('Ontwikkelblok succesvol toegevoegd.', 'success');
        }
    });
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
