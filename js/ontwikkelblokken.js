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
    blockElement('teamSelect').addEventListener('change', () => { updateBlockTeamSelection(); loadBlocks(); });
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
            await loadBlocks();
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    try {
        const user = await requireAuth();
        if (!user) return;
        initializeBlockForm();
        initializeBlockFilters();
        initializeBlockEdit();
        initializeBlockDelete();
        await loadBlockTeams(user);
        await loadBlocks();
        const params = new URLSearchParams(location.search);
        const requested = params.get('team');
        if (availableBlockTeams.some(team => team.id === requested)) {
            const back = blockElement('backLink');
            back.href = 'team.html?id=' + encodeURIComponent(requested);
            back.textContent = '← Terug naar team';
            if (params.get('add') === '1') {
                params.delete('add');
                history.replaceState(null, '', location.pathname + '?' + params.toString());
                bootstrap.Modal.getOrCreateInstance(blockElement('addBlockModal')).show();
            }
        }
    } catch (error) {
        console.error('Ontwikkelblokken initialiseren:', error);
        showMessage('De teams konden niet worden geladen. Probeer de pagina opnieuw te laden.', 'danger');
    }
});


let blockLoadVersion = 0;
function blockNode(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function blockDateLabel(value) {
    return value.split('-').reverse().join('-');
}
function renderBlockOverview(blocks) {
    const container = blockElement('blocksContainer');
    container.replaceChildren();
    blockElement('blockResultsCount').textContent = `${blocks.length} ontwikkelblokken gevonden`;
    if (!blocks.length) {
        container.append(blockNode('div', 'panel text-center text-secondary', allTeamBlocks.length ? 'Geen ontwikkelblokken gevonden met deze filters.' : 'Nog geen ontwikkelblokken voor dit team.'));
        return;
    }
    const grid = blockNode('div', 'row g-3');
    for (const block of blocks) {
        const col = blockNode('div', 'col-12 col-md-6');
        const card = blockNode('article', 'panel');
        const header = blockNode('div', 'd-flex flex-wrap align-items-center justify-content-between gap-2 mb-3');
        header.append(blockNode('h2', 'h5 mb-0 text-break', block.name), blockNode('span', `badge ${block.active ? 'text-bg-success' : 'text-bg-secondary'}`, block.active ? 'Actief' : 'Inactief'));
        const days = Math.round((Date.parse(block.end_date) - Date.parse(block.start_date)) / 86400000) + 1;
        card.append(header,
            blockNode('p', 'mb-2', `${blockDateLabel(block.start_date)} t/m ${blockDateLabel(block.end_date)}`),
            blockNode('p', 'text-secondary mb-2', `Duur: ${days} ${days === 1 ? 'dag' : 'dagen'}`),
            blockNode('p', 'text-secondary mb-3', `${block.evaluations?.[0]?.count ?? 0} gekoppelde evaluaties`));
        const actions = blockNode('div', 'd-flex flex-wrap gap-2 border-top pt-3');
        for (const label of ['Wijzigen', block.active ? 'Deactiveren' : 'Activeren', 'Verwijderen']) {
            const button = blockNode('button', 'btn btn-sm btn-outline-secondary', label);
            button.type = 'button'; button.disabled = pendingBlockToggles.has(block.id);
            if (label === 'Wijzigen') { button.className = 'btn btn-sm btn-outline-light'; button.addEventListener('click', () => openBlockEdit(block)); }
            if (label === 'Activeren' || label === 'Deactiveren') {
                button.addEventListener('click', () => toggleBlockActive(block));
            }
            if (label === 'Verwijderen') { button.className = 'btn btn-sm btn-outline-danger'; button.addEventListener('click', () => openBlockDelete(block)); }
            actions.append(button);
        }
        card.append(actions); col.append(card); grid.append(col);
    }
    container.append(grid);
}
async function loadBlocks() {
    const version = ++blockLoadVersion;
    allTeamBlocks = [];
    setBlockFiltersEnabled(false);
    const teamId = blockElement('teamSelect').value;
    const container = blockElement('blocksContainer');
    for (const id of ['blockCount','activeBlockCount','inactiveBlockCount']) blockElement(id).textContent = '-';
    blockElement('blockResultsCount').textContent = '';
    container.replaceChildren(blockNode('div', 'panel text-center text-secondary', 'Selecteer een team om ontwikkelblokken te bekijken.'));
    if (!availableBlockTeams.some(t => t.id === teamId)) return;
    container.replaceChildren(blockNode('div', 'panel text-center text-secondary', 'Ontwikkelblokken laden...'));
    try {
        const { data, error } = await supabaseClient.from('development_blocks')
            .select('id,team_id,name,start_date,end_date,active,evaluations(count)')
            .eq('team_id', teamId).order('start_date').order('name');
        if (version !== blockLoadVersion) return;
        if (error) throw error;
        allTeamBlocks = data || [];
        blockElement('blockCount').textContent = allTeamBlocks.length;
        blockElement('activeBlockCount').textContent = allTeamBlocks.filter(b => b.active).length;
        blockElement('inactiveBlockCount').textContent = allTeamBlocks.filter(b => !b.active).length;
        setBlockFiltersEnabled(true);
        applyBlockFilters();
    } catch (error) {
        if (version !== blockLoadVersion) return;
        console.error('Ontwikkelblokken laden:', error);
        container.replaceChildren(blockNode('div', 'panel text-danger', 'Ontwikkelblokken konden niet worden geladen. Probeer opnieuw.'));
    }
}


let allTeamBlocks = [];
function setBlockFiltersEnabled(enabled) {
    for (const id of ['searchBlock', 'statusFilter', 'periodFilter', 'resetFiltersButton']) {
        blockElement(id).disabled = !enabled;
    }
}
function localBlockToday() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}
function applyBlockFilters() {
    const search = blockElement('searchBlock').value.trim().toLocaleLowerCase('nl-NL');
    const status = blockElement('statusFilter').value;
    const period = blockElement('periodFilter').value;
    const today = localBlockToday();
    const filtered = allTeamBlocks.filter(block => {
        if (!block.name.toLocaleLowerCase('nl-NL').includes(search)) return false;
        if (status === 'active' && !block.active) return false;
        if (status === 'inactive' && block.active) return false;
        if (period === 'past' && !(block.end_date < today)) return false;
        if (period === 'current' && !(block.start_date <= today && today <= block.end_date)) return false;
        if (period === 'future' && !(block.start_date > today)) return false;
        return true;
    });
    renderBlockOverview(filtered);
}
function initializeBlockFilters() {
    blockElement('searchBlock').addEventListener('input', applyBlockFilters);
    for (const id of ['statusFilter', 'periodFilter']) {
        blockElement(id).addEventListener('change', applyBlockFilters);
    }
    blockElement('resetFiltersButton').addEventListener('click', () => {
        for (const id of ['searchBlock', 'statusFilter', 'periodFilter']) blockElement(id).value = '';
        applyBlockFilters();
    });
}

let editingBlock = null;
function updateEditBlockDuration() {
    const start = blockElement('editBlockStartDate');
    const end = blockElement('editBlockEndDate');
    const duration = blockElement('editBlockDuration');
    end.min = start.value;
    end.setCustomValidity('');
    const invalid = start.value && end.value && end.value < start.value;
    duration.classList.toggle('text-danger', !!invalid);
    duration.classList.toggle('text-pink', !invalid);
    if (invalid) end.setCustomValidity('De einddatum mag niet vóór de begindatum liggen.');
    duration.textContent = invalid ? end.validationMessage : !start.value || !end.value ? 'Selecteer beide datums.' : `Duur ontwikkelblok: ${Math.round((end.valueAsNumber-start.valueAsNumber)/86400000)+1} dag(en)`;
}
function openBlockEdit(block) {
    editingBlock = block;
    const team = availableBlockTeams.find(t => t.id === block.team_id);
    if (!team) return;
    blockElement('editBlockTeam').replaceChildren(new Option(`${team.name} – ${team.season}`, team.id));
    blockElement('editBlockName').value = block.name;
    blockElement('editBlockStartDate').value = block.start_date;
    blockElement('editBlockEndDate').value = block.end_date;
    blockElement('editBlockActive').checked = block.active;
    blockElement('editBlockMessage').replaceChildren();
    const warning = blockElement('editBlockWarning');
    warning.hidden = !(block.evaluations?.[0]?.count > 0);
    warning.textContent = 'Dit blok heeft gekoppelde evaluaties. Wijzigingen zijn ook zichtbaar bij historische evaluaties. De evaluaties blijven behouden.';
    blockElement('saveEditedBlockButton').disabled = false;
    updateEditBlockDuration();
    bootstrap.Modal.getOrCreateInstance(blockElement('editBlockModal')).show();
}
function initializeBlockEdit() {
    const form = blockElement('editBlockForm');
    const modal = blockElement('editBlockModal');
    const button = blockElement('saveEditedBlockButton');
    let saving = false;
    const fail = text => blockElement('editBlockMessage').replaceChildren(blockNode('div','alert alert-danger',text));
    for (const id of ['editBlockStartDate','editBlockEndDate']) {
        blockElement(id).addEventListener('input',updateEditBlockDuration);
        blockElement(id).addEventListener('change',updateEditBlockDuration);
    }
    modal.addEventListener('hide.bs.modal', e => { if (saving) e.preventDefault(); });
    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (saving || !editingBlock) return;
        blockElement('editBlockMessage').replaceChildren();
        updateEditBlockDuration();
        const name = blockElement('editBlockName').value.trim();
        const start_date = blockElement('editBlockStartDate').value;
        const end_date = blockElement('editBlockEndDate').value;
        const active = blockElement('editBlockActive').checked;
        if (!name || name.length > 100) return fail('Vul een naam van 1 tot 100 tekens in.');
        if (!start_date || !end_date || end_date < start_date || !form.reportValidity()) return fail('Controleer de datums.');
        const block = editingBlock;
        saving = true;
        const controls = Array.from(form.elements);
        const previous = controls.map(c => c.disabled);
        controls.forEach(c => c.disabled = true);
        button.textContent = 'Opslaan...';
        let saved = false;
        try {
            const {data,error} = await supabaseClient.from('development_blocks').update({name,start_date,end_date,active}).eq('id',block.id).eq('team_id',block.team_id).select('id').single();
            if (error) throw error;
            if (!data) throw new Error('Geen record gewijzigd');
            saved = true;
        } catch(error) {
            console.error('Ontwikkelblok wijzigen:',error);
            fail(error.code === '23505' ? 'Een ontwikkelblok met deze naam bestaat al binnen dit team.' : 'Wijzigen kon niet worden bevestigd. Controleer de gegevens en probeer opnieuw.');
        } finally {
            saving = false;
            controls.forEach((c,i) => c.disabled = previous[i]);
            button.textContent = 'Opslaan';
        }
        if (saved) {
            bootstrap.Modal.getOrCreateInstance(modal).hide();
            showMessage('Ontwikkelblok succesvol gewijzigd.','success');
            await loadBlocks();
        }
    });
}


const pendingBlockToggles = new Set();
async function toggleBlockActive(block) {
    if (pendingBlockToggles.has(block.id)) return;
    if (!availableBlockTeams.some(t => t.id === block.team_id)) return;
    const active = !block.active;
    if (!active && !window.confirm(`Wil je "${block.name}" deactiveren? Gekoppelde evaluaties blijven behouden.`)) return;
    pendingBlockToggles.add(block.id);
    applyBlockFilters();
    try {
        const {data,error} = await supabaseClient.from('development_blocks')
            .update({active}).eq('id',block.id).eq('team_id',block.team_id)
            .eq('active',block.active).select('id').single();
        if (error) throw error;
        if (!data) throw new Error('Geen record gewijzigd');
        showMessage(active ? 'Ontwikkelblok succesvol geactiveerd.' : 'Ontwikkelblok succesvol gedeactiveerd.', 'success');
    } catch (error) {
        console.error('Status wijzigen:',error);
        showMessage('Statuswijziging kon niet worden bevestigd. Controleer het overzicht en probeer opnieuw.', 'danger');
    } finally {
        pendingBlockToggles.delete(block.id);
        await loadBlocks();
    }
}

let deletingBlock = null;
let blockDeleteBusy = false;
let blockDeleteAllowed = false;
async function countBlockEvaluations(block) {
    const {count,error} = await supabaseClient.from('evaluations').select('id',{count:'exact',head:true}).eq('block_id',block.id);
    if (error) throw error;
    if (!Number.isInteger(count)) throw new Error('Aantal onbekend');
    return count;
}
function refreshBlockDeleteButton() {
    blockElement('confirmDeleteBlockButton').disabled = blockDeleteBusy || !blockDeleteAllowed || !deletingBlock || blockElement('deleteBlockConfirmation').value !== deletingBlock.name;
    blockElement('deleteBlockConfirmation').disabled = blockDeleteBusy || !blockDeleteAllowed;
}
async function openBlockDelete(block) {
    if (blockDeleteBusy || !availableBlockTeams.some(t=>t.id===block.team_id)) return;
    deletingBlock = block;
    blockDeleteBusy = true;
    blockDeleteAllowed = false;
    blockElement('deleteBlockName').textContent = block.name;
    blockElement('deleteBlockCount').textContent = '-';
    blockElement('deleteBlockConfirmation').value = '';
    blockElement('deleteBlockMessage').replaceChildren();
    const safety = blockElement('deleteBlockSafety');
    safety.textContent = 'Gekoppelde evaluaties controleren...';
    refreshBlockDeleteButton();
    bootstrap.Modal.getOrCreateInstance(blockElement('deleteBlockModal')).show();
    try {
        const count = await countBlockEvaluations(block);
        blockElement('deleteBlockCount').textContent = count;
        blockDeleteAllowed = count === 0;
        safety.textContent = count ? 'Verwijderen is niet toegestaan: er zijn gekoppelde evaluaties.' : 'Dit ontwikkelblok kan definitief worden verwijderd. Deze actie kan niet ongedaan worden gemaakt.';
    } catch(error) {
        console.error('Verwijdercontrole:',error);
        safety.textContent = 'Controle mislukt. Verwijderen is geblokkeerd.';
    } finally { blockDeleteBusy = false; refreshBlockDeleteButton(); }
}
function initializeBlockDelete() {
    const modal = blockElement('deleteBlockModal');
    const button = blockElement('confirmDeleteBlockButton');
    blockElement('deleteBlockConfirmation').addEventListener('input',refreshBlockDeleteButton);
    modal.addEventListener('hide.bs.modal',e=>{if(blockDeleteBusy)e.preventDefault();});
    blockElement('deleteBlockForm').addEventListener('submit',async e=>{
        e.preventDefault();
        if(blockDeleteBusy || !blockDeleteAllowed || !deletingBlock || blockElement('deleteBlockConfirmation').value !== deletingBlock.name) return;
        const block = deletingBlock;
        blockDeleteBusy = true;
        refreshBlockDeleteButton();
        button.textContent = 'Verwijderen...';
        let deleted = false;
        try {
            const count = await countBlockEvaluations(block);
            blockElement('deleteBlockCount').textContent = count;
            if(count !== 0) { blockDeleteAllowed = false; throw new Error('Gekoppelde evaluaties'); }
            const {data,error} = await supabaseClient.from('development_blocks').delete().eq('id',block.id).eq('team_id',block.team_id).eq('name',block.name).select('id').single();
            if(error) throw error;
            if(!data) throw new Error('Geen record verwijderd');
            deleted = true;
        } catch(error) {
            console.error('Ontwikkelblok verwijderen:',error);
            blockDeleteAllowed = false;
            blockElement('deleteBlockMessage').replaceChildren(blockNode('div','alert alert-danger',error.code==='23503' ? 'Verwijderen geblokkeerd: gekoppelde evaluaties.' : 'Verwijderen kon niet worden bevestigd. Sluit het formulier en vernieuw het overzicht.'));
        } finally {
            blockDeleteBusy = false;
            button.textContent = 'Definitief verwijderen';
            refreshBlockDeleteButton();
        }
        if(deleted) {
            bootstrap.Modal.getOrCreateInstance(modal).hide();
            showMessage('Ontwikkelblok succesvol verwijderd.','success');
            await loadBlocks();
        }
    });
}
