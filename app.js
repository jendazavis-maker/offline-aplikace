const drinkTypes = ["Mléko", "Espresso", "Coffe", "Long", "Doppio+"];
let drinkCounts = {};

drinkTypes.forEach(type => drinkCounts[type] = 0);

const container = document.getElementById('drinks-container');
const userSelect = document.getElementById('user-select');
const submitBtn = document.getElementById('btn-submit');
const statusMsg = document.getElementById('status-message');

const savedUser = localStorage.getItem('lastCoffeeUser');
if (savedUser) {
    userSelect.value = savedUser;
    submitBtn.disabled = false;
}

userSelect.addEventListener('change', (e) => {
    const userId = e.target.value;
    localStorage.setItem('lastCoffeeUser', userId);
    submitBtn.disabled = false;
});

function renderDrinks() {
    container.innerHTML = ''; 
    drinkTypes.forEach(type => {
        const div = document.createElement('div');
        div.className = 'drink-item';
        const displayName = type === "Coffe" ? "Coffee" : type;

        div.innerHTML = `
            <div class="drink-name">${displayName}</div>
            <div class="controls">
                <button class="btn-ctrl btn-minus" data-type="${type}">-</button>
                <span class="drink-count" id="count-${type}">${drinkCounts[type]}</span>
                <button class="btn-ctrl btn-plus" data-type="${type}">+</button>
            </div>
        `;
        container.appendChild(div);
    });

    document.querySelectorAll('.btn-plus').forEach(btn => {
        btn.addEventListener('click', () => updateCount(btn.dataset.type, 1));
    });
    
    document.querySelectorAll('.btn-minus').forEach(btn => {
        btn.addEventListener('click', () => updateCount(btn.dataset.type, -1));
    });
}

function updateCount(type, change) {
    if (drinkCounts[type] + change >= 0) {
        drinkCounts[type] += change;
        document.getElementById(`count-${type}`).innerText = drinkCounts[type];
    }
}

async function sendToAPI(payload) {
    try {
        const response = await fetch('https://crm.skch.cz/ajax0/procedure.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return response.ok || response.type === 'opaque';
    } catch (error) {
        return false;
    }
}

async function processOfflineQueue() {
    let queue = JSON.parse(localStorage.getItem('coffeeQueue')) || [];
    if (queue.length === 0) return;

    showMessage("Připojeno. Odesílám uložená data...", "success");
    let remainingQueue = [];

    for (let payload of queue) {
        const success = await sendToAPI(payload);
        if (!success) {
            remainingQueue.push(payload);
        }
    }

    localStorage.setItem('coffeeQueue', JSON.stringify(remainingQueue));
    
    if (remainingQueue.length === 0) {
        showMessage("Všechna offline data byla úspěšně odeslána!", "success");
    }
}

window.addEventListener('online', processOfflineQueue);
window.addEventListener('offline', () => showMessage("Jsi offline. Data se uloží lokálně.", "error"));

submitBtn.addEventListener('click', async () => {
    const userId = userSelect.value;
    
    const drinksArray = drinkTypes.map(type => ({
        "type": type,
        "value": drinkCounts[type]
    }));

    const totalDrinks = drinksArray.reduce((sum, drink) => sum + drink.value, 0);
    if (totalDrinks === 0) {
        showMessage("Nevybral jsi žádný nápoj.", "error");
        return;
    }

    const payload = { "user": userId, "drinks": drinksArray };
    submitBtn.disabled = true;

    const dailyTally = updateDailyTally(drinksArray);

    if (navigator.onLine) {
        submitBtn.innerText = "Odesílám...";
        const success = await sendToAPI(payload);
        
        if (success) {
            showMessage("Úspěšně zaznamenáno!", "success");
        } else {
            saveOffline(payload);
        }
    } else {
        saveOffline(payload);
    }

    triggerDailyNotification(dailyTally);
    resetCounts();
    submitBtn.disabled = false;
    submitBtn.innerText = "Odeslat";
});

function saveOffline(payload) {
    let queue = JSON.parse(localStorage.getItem('coffeeQueue')) || [];
    queue.push(payload);
    localStorage.setItem('coffeeQueue', JSON.stringify(queue));
    showMessage("Jsi offline. Data uložena a odešlou se později.", "error");
}

function updateDailyTally(drinksArray) {
    const today = new Date().toISOString().split('T')[0];
    const tallyKey = `coffeeTally_${today}`;
    let tally = JSON.parse(localStorage.getItem(tallyKey)) || {};

    drinksArray.forEach(d => {
        if (!tally[d.type]) tally[d.type] = 0;
        tally[d.type] += d.value;
    });

    localStorage.setItem(tallyKey, JSON.stringify(tally));
    return tally;
}

function triggerDailyNotification(tally) {
    let text = "Tvůj dnešní příjem:\n";
    let total = 0;
    for (let [drink, count] of Object.entries(tally)) {
        if (count > 0) {
            text += `- ${drink}: ${count}x\n`;
            total += count;
        }
    }

    if (total === 0) return;

    if (Notification.permission === "granted") {
        new Notification("☕ Denní přehled kávy", { body: text });
    } else if (Notification.permission !== "denied") {
        Notification.requestPermission().then(permission => {
            if (permission === "granted") {
                new Notification("☕ Denní přehled kávy", { body: text });
            }
        });
    }
}

function showMessage(msg, type) {
    statusMsg.innerText = msg;
    statusMsg.className = type;
    setTimeout(() => { statusMsg.innerText = ''; }, 4000);
}

function resetCounts() {
    drinkTypes.forEach(type => {
        drinkCounts[type] = 0;
        document.getElementById(`count-${type}`).innerText = 0;
    });
}

renderDrinks();
if (navigator.onLine) {
    processOfflineQueue();
}

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(err => console.log(err));
    });
}