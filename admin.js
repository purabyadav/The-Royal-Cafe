let allOrders = RoyalDB.getOrders();
let knownOrderIds = new Set(allOrders.map(o => o.id));
let isFirstLoad = true;
let adminStatusFilter = "All";
let adminSearchText = "";

const liveDB = (typeof firebase !== "undefined" && firebase.apps.length) ? firebase.firestore() : null;

function setAdminFilter(status, btn) {
    adminStatusFilter = status;
    document.querySelectorAll(".cat-pill-btn").forEach(b => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
    renderCounter();
}

$("#adminSearchInput").on("input", function () {
    adminSearchText = this.value.toLowerCase().trim();
    renderCounter();
});

function renderCounter() {
    const activeCount = allOrders.filter(o => o.status === "Pending" || o.status === "Preparing").length;
    const readyCount = allOrders.filter(o => o.status === "Ready").length;
    const totalRevenue = allOrders.reduce((sum, o) => sum + (parseInt(o.total) || 0), 0);

    $("#statTotalOrders").text(allOrders.length);
    $("#statActiveOrders").text(activeCount);
    $("#statReadyOrders").text(readyCount);
    $("#statTotalRevenue").text(`₹${totalRevenue}`);

    const filteredOrders = allOrders.filter(o => {
        const matchStatus = adminStatusFilter === "All" || o.status === adminStatusFilter;
        const matchQuery = String(o.table).toLowerCase().includes(adminSearchText) || o.id.toLowerCase().includes(adminSearchText);
        return matchStatus && matchQuery;
    });

    if (!filteredOrders.length) {
        $("#adminOrdersGrid").html(`<div class="col-12 text-center opacity-75 my-4">Abhi is filter mein koi order nahi hai.</div>`);
        return;
    }

    $("#adminOrdersGrid").html(filteredOrders.map((o) => `
        <div class="col-md-4">
            <div class="admin-order-card">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <strong class="text-warning fs-5">Table #${o.table}</strong>
                    <span class="badge ${o.status === 'Ready' ? 'bg-success' : 'bg-warning text-dark'}">${o.status}</span>
                </div>
                <p class="small opacity-75 mb-2">ID: <strong>${o.id}</strong> • ${o.time}</p>
                
                <div class="border-top pt-2 mb-2">
                    ${o.items.map(i => `
                        <div class="d-flex justify-content-between small mb-1">
                            <span>${i.name} × ${i.qty}</span>
                            <strong>₹${i.price * i.qty}</strong>
                        </div>
                    `).join("")}
                </div>
                
                <div class="border-top pt-2 mb-2 d-flex justify-content-between">
                    <span>Grand Total</span>
                    <strong class="text-warning fs-5">₹${o.total}</strong>
                </div>

                <div class="d-flex gap-2 mt-2">
                    <button class="btn btn-outline-warning btn-sm w-50" onclick="updateOrderById('${o.id}', 'Preparing')">👨‍🍳 Preparing</button>
                    <button class="btn btn-gold btn-sm w-50" onclick="updateOrderById('${o.id}', 'Ready')">✅ Ready</button>
                    <button class="btn btn-secondary btn-sm" onclick="openCounterBillModal('${o.id}')">🖨️</button>
                </div>
            </div>
        </div>
    `).join(""));
}

async function updateOrderById(orderId, status) {
    const idx = allOrders.findIndex(o => o.id === orderId);
    if (idx !== -1) {
        allOrders[idx].status = status;
        RoyalDB.saveOrders(allOrders);
        renderCounter();
    }

    if (liveDB) {
        try {
            await liveDB.collection("orders").doc(orderId).update({ status });
        } catch (err) {
            console.error("Firebase Update Error:", err);
        }
    }
}

function openCounterBillModal(orderId) {
    const o = allOrders.find(item => item.id === orderId);
    if (!o) return;

    $("#cBillId").text(`#${o.id}`);
    $("#cBillTable").text(`#${o.table}`);
    $("#cBillDate").text(o.date || new Date().toLocaleDateString('en-IN'));
    $("#cBillTime").text(o.time);
    $("#cBillGrandTotal").text(`₹${o.total}`);

    $("#cBillItemsBody").html(o.items.map(i => `
        <tr>
            <td>${i.name}</td>
            <td style="text-align:center;">${i.qty}</td>
            <td style="text-align:right;">₹${i.price}</td>
            <td style="text-align:right;"><strong>₹${i.price * i.qty}</strong></td>
        </tr>
    `).join(""));

    $("#counterBillModal").removeClass("d-none");
    setTimeout(() => window.print(), 300);
}

$("#clearOrdersBtn").on("click", async () => {
    if (confirm("Kya aap saare purane orders delete karna chahte hain?")) {
        if (liveDB) {
            const snap = await liveDB.collection("orders").get();
            const batch = liveDB.batch();
            snap.forEach(doc => batch.delete(doc.ref));
            await batch.commit();
        }
        allOrders = [];
        knownOrderIds.clear();
        RoyalDB.saveOrders([]);
        renderCounter();
    }
});

// Firebase Live Listener (Phone se aane wale orders ke liye)
if (liveDB) {
    liveDB.collection("orders").orderBy("timestamp", "desc").onSnapshot(snapshot => {
        const fetched = [];
        let hasNewOrder = false;

        snapshot.forEach(doc => {
            const data = doc.data();
            fetched.push(data);
            if (!isFirstLoad && !knownOrderIds.has(data.id)) {
                hasNewOrder = true;
            }
            knownOrderIds.add(data.id);
        });

        allOrders = fetched;
        RoyalDB.saveOrders(allOrders);
        renderCounter();

        if (hasNewOrder) {
            RoyalDB.playBell();
        }
        isFirstLoad = false;
    }, err => {
        console.error("Firebase Listen Error:", err);
    });
} else {
    setInterval(() => {
        allOrders = RoyalDB.getOrders();
        renderCounter();
    }, 1500);
}

renderCounter();
