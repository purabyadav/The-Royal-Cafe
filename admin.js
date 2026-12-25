let allOrders = RoyalDB.getOrders();
let knownSignature = "";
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
    const activeOrders = allOrders.filter(o => o.paymentStatus !== "Paid");
    const pendingPreparingCount = activeOrders.filter(o => o.status === "Pending" || o.status === "Preparing").length;
    const readyCount = activeOrders.filter(o => o.status === "Ready").length;
    const totalRevenue = allOrders.reduce((sum, o) => sum + (parseInt(o.total) || 0), 0);

    $("#statTotalOrders").text(allOrders.length);
    $("#statActiveOrders").text(pendingPreparingCount);
    $("#statReadyOrders").text(readyCount);
    $("#statTotalRevenue").text(`₹${totalRevenue}`);

    const filteredOrders = allOrders.filter(o => {
        const isPaid = o.paymentStatus === "Paid";
        let matchStatus = true;
        if (adminStatusFilter === "Paid") {
            matchStatus = isPaid;
        } else if (adminStatusFilter === "All") {
            matchStatus = !isPaid;
        } else {
            matchStatus = !isPaid && o.status === adminStatusFilter;
        }
        const matchQuery = String(o.table).toLowerCase().includes(adminSearchText) || o.id.toLowerCase().includes(adminSearchText);
        return matchStatus && matchQuery;
    });

    if (!filteredOrders.length) {
        $("#adminOrdersGrid").html(`<div class="col-12 text-center opacity-75 my-4">Abhi is filter mein koi order nahi hai.</div>`);
        return;
    }

    $("#adminOrdersGrid").html(filteredOrders.map((o) => {
        const isVerifying = o.paymentStatus === "Verifying";
        const isPaid = o.paymentStatus === "Paid";
        const tableUnpaidOrders = allOrders.filter(item => String(item.table) === String(o.table) && item.paymentStatus !== "Paid");
        const tableTotal = tableUnpaidOrders.reduce((s, item) => s + (parseInt(item.total) || 0), 0);

        return `
        <div class="col-md-4">
            <div class="admin-order-card" style="${isVerifying ? 'border: 2px solid #22c55e; box-shadow: 0 0 15px rgba(34,197,94,0.4);' : ''}">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <strong class="text-warning fs-5">Table #${o.table}</strong>
                    <div>
                        ${isVerifying ? '<span class="badge bg-success me-1">💳 Verifying Payment</span>' : ''}
                        ${isPaid ? '<span class="badge bg-secondary me-1">💰 PAID</span>' : ''}
                        <span class="badge ${o.status === 'Ready' ? 'bg-success' : 'bg-warning text-dark'}">${o.status}</span>
                    </div>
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
                    <span>This Order: <strong>₹${o.total}</strong></span>
                    ${!isPaid ? `<span class="text-warning">Table Total: <strong>₹${tableTotal}</strong></span>` : ''}
                </div>

                ${!isPaid ? `
                <div class="d-flex gap-2 mt-2">
                    <button class="btn btn-outline-warning btn-sm w-50" onclick="updateOrderStatus('${o.id}', 'Preparing')">👨‍🍳 Preparing</button>
                    <button class="btn btn-gold btn-sm w-50" onclick="updateOrderStatus('${o.id}', 'Ready')">✅ Ready</button>
                </div>
                <button class="btn btn-success btn-sm w-100 mt-2 fw-bold" onclick="confirmTablePaymentAndPrint('${o.table}')">
                    💰 Confirm Payment (₹${tableTotal}) & Print Combined Bill
                </button>
                ` : `
                <button class="btn btn-secondary btn-sm w-100 mt-2" onclick="printSingleHistoryBill('${o.id}')">🖨️ Reprint Receipt</button>
                `}
            </div>
        </div>
        `;
    }).join(""));
}

async function updateOrderStatus(orderId, status) {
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

async function confirmTablePaymentAndPrint(tableNo) {
    const tableOrders = allOrders.filter(o => String(o.table) === String(tableNo) && o.paymentStatus !== "Paid");
    if (!tableOrders.length) return;

    const mergedMap = {};
    let grandTotal = 0;

    tableOrders.forEach(o => {
        grandTotal += (parseInt(o.total) || 0);
        (o.items || []).forEach(item => {
            const key = `${item.name}-${item.price}`;
            if (!mergedMap[key]) {
                mergedMap[key] = { name: item.name, price: item.price, qty: 0 };
            }
            mergedMap[key].qty += item.qty;
        });
    });

    const combinedItems = Object.values(mergedMap);

    if (liveDB) {
        const batch = liveDB.batch();
        tableOrders.forEach(o => {
            const ref = liveDB.collection("orders").doc(o.id);
            batch.update(ref, { paymentStatus: "Paid", status: "Ready" });
        });
        await batch.commit();
    }

    allOrders.forEach(o => {
        if (String(o.table) === String(tableNo) && o.paymentStatus !== "Paid") {
            o.paymentStatus = "Paid";
            o.status = "Ready";
        }
    });
    RoyalDB.saveOrders(allOrders);
    renderCounter();

    $("#cBillId").text(`#BILL-${Math.floor(1000 + Math.random() * 9000)}`);
    $("#cBillTable").text(`#${tableNo}`);
    $("#cBillDate").text(new Date().toLocaleDateString('en-IN'));
    $("#cBillTime").text(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    $("#cBillGrandTotal").text(`₹${grandTotal}`);

    $("#cBillItemsBody").html(combinedItems.map(i => `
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

function printSingleHistoryBill(orderId) {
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

$("#saveAndClearDayBtn").on("click", async () => {
    if (!allOrders.length) return alert("Aaj abhi koi order save karne ke liye nahi hai.");

    const todayStr = new Date().toISOString().split("T")[0];
    let totalRevenue = 0;
    let csvRows = ["Order ID,Table No,Date,Time,Items,Amount (INR),Payment Status"];

    allOrders.forEach(o => {
        const amt = parseInt(o.total) || 0;
        totalRevenue += amt;
        const itemsText = (o.items || []).map(i => `${i.name} (x${i.qty})`).join(" | ");
        csvRows.push(`"${o.id}","Table ${o.table}","${o.date || todayStr}","${o.time}","${itemsText}","${amt}","${o.paymentStatus || 'Unpaid'}"`);
    });

    csvRows.push(`"","","","","TOTAL TODAY EARNING","₹${totalRevenue}",""`);

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `The_Royal_Cafe_Report_${todayStr}.csv`;
    link.click();

    if (confirm(`Aaj ki report (Total Earning: ₹${totalRevenue}) aapke laptop mein download ho gayi hai!\n\nKya ab aap kal ke liye saari purani history CLEAR (Reset) karna chahte hain?`)) {
        if (liveDB) {
            const snap = await liveDB.collection("orders").get();
            const batch = liveDB.batch();
            snap.forEach(doc => batch.delete(doc.ref));
            await batch.commit();
        }
        allOrders = [];
        RoyalDB.saveOrders([]);
        renderCounter();
    }
});

if (liveDB) {
    liveDB.collection("orders").orderBy("timestamp", "desc").onSnapshot(snapshot => {
        const fetched = [];
        snapshot.forEach(doc => fetched.push(doc.data()));

        const newSig = fetched.map(o => `${o.id}:${o.paymentStatus}`).join("|");
        if (!isFirstLoad && newSig !== knownSignature) {
            if (RoyalDB.playCounterBell) RoyalDB.playCounterBell();
        }

                

        knownSignature = newSig;
        allOrders = fetched;
        RoyalDB.saveOrders(allOrders);
        renderCounter();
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

