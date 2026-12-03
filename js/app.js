// DCG Player Development
// Algemene applicatiefuncties

// Applicatie-instellingen
const APP_CONFIG = {
    name: 'DCG Player Development',
    version: '1.0.0',
    locale: 'nl-NL'
};

// Trainersprofiel ophalen
async function getTrainerProfile() {
    const user = await getCurrentUser();

    if (!user) {
        return null;
    }

    const { data, error } = await supabaseClient
        .from('profiles')
        .select('id, full_name')
        .eq('id', user.id)
        .single();

    if (error) {
        throw error;
    }

    return data;
}

// Datum weergeven in Nederlands formaat
function formatDate(date) {
    if (!date) {
        return '-';
    }

    return new Date(date).toLocaleDateString(
        APP_CONFIG.locale
    );
}

// Melding tonen
function showMessage(message, type = 'success') {
    const container = document.getElementById(
        'messageContainer'
    );

    if (!container) {
        return;
    }

    const allowedTypes = [
        'success', 'danger', 'warning', 'info'
    ];

    const alertType = allowedTypes.includes(type)
        ? type
        : 'info';

    const alert = document.createElement('div');

    alert.className = `alert alert-${alertType}`;
    alert.setAttribute('role', 'alert');
    alert.textContent = message;

    container.replaceChildren(alert);
}

// Melding verwijderen
function clearMessage() {
    const container = document.getElementById(
        'messageContainer'
    );

    if (container) {
        container.replaceChildren();
    }
}
