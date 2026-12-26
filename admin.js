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

    // Separate Cash & UPI Revenue Calculation (Paid Orders)
    const paidOrders = allOrders.filter(o => o.paymentStatus === "Paid");
    const cashRevenue = paidOrders
        .filter(o => o.paymentMethod === "CASH")
        .reduce((sum, o) => sum + (parseInt(o.total) || 0), 0);
    const upiRevenue = paidOrders
        .filter(o => o.paymentMethod !== "CASH")
        .reduce((sum, o) => sum + (parseInt(o.total) || 0), 0);
    const totalRevenue = cashRevenue + upiRevenue;

    $("#statTotalOrders").text(allOrders.length);
    $("#statActiveOrders").text(pendingPreparingCount);
    $("#statReadyOrders").text(readyCount);
    $("#statCashRevenue").text(`₹${cashRevenue}`);
    $("#statUpiRevenue").text(`₹${upiRevenue}`);
    $("#statTotalRevenue").text(`₹${totalRevenue}`);

    const filteredOrders = allOrders.filter(o => {
        const isPaid = o.paymentStatus === "Paid";
        let matchStatus = true;
        if (adminStatusFilter === "Paid") {
            matchStatus = isPaid;
        } else if (adminStatusFilter === "Cash_Requested") {
            matchStatus = !isPaid && o.paymentStatus === "Cash_Requested";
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
        const isCashReq = o.paymentStatus === "Cash_Requested";
        const isPaid = o.paymentStatus === "Paid";
        const tableUnpaidOrders = allOrders.filter(item => String(item.table) === String(o.table) && item.paymentStatus !== "Paid");
        const tableTotal = tableUnpaidOrders.reduce((s, item) => s + (parseInt(item.total) || 0), 0);

        // Card highlight border for Cash Request or UPI Verifying
        let cardBorderStyle = "";
        if (isCashReq) {
            cardBorderStyle = "border: 2px solid #f59e0b; box-shadow: 0 0 18px rgba(245, 158, 11, 0.5);";
        } else if (isVerifying) {
            cardBorderStyle = "border: 2px solid #22c55e; box-shadow: 0 0 15px rgba(34, 197, 94, 0.4);";
        }

        const payModeLabel = o.paymentMethod === "CASH" ? "CASH" : "UPI";

        return `
        <div class="col-md-4">
            <div class="admin-order-card" style="${cardBorderStyle}">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <strong class="text-warning fs-5">Table #${o.table}</strong>
                    <div>
                        ${isCashReq ? '<span class="badge bg-warning text-dark me-1">💵 CASH REQUEST</span>' : ''}
                        ${isVerifying ? '<span class="badge bg-success me-1">📱 UPI Verifying</span>' : ''}
                        ${isPaid ? `<span class="badge bg-secondary me-1">💰 PAID (${payModeLabel})</span>` : ''}
                        <span class="badge ${o.status === 'Ready' ? 'bg-success' : 'bg-warning text-dark'}">${o.status}</span>
                    </div>
                </div>
                <p class="small opacity-75 mb-2">ID: <strong>${o.id}</strong> • ${o.time}</p>
                
                ${isCashReq ? `
                <div class="alert alert-warning text-dark small py-1 px-2 mb-2 fw-semibold">
                    🔔 Table #${o.table} customer Cash payment ke liye counter par aa rahe hain!
                </div>` : ''}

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
                <button class="btn ${isCashReq ? 'btn-warning text-dark' : 'btn-success'} btn-sm w-100 mt-2 fw-bold" onclick="confirmTablePaymentAndPrint('${o.table}', '${isCashReq ? 'CASH' : 'UPI'}')">
                    ${isCashReq ? `💵 Confirm Cash Received (₹${tableTotal}) & Clear` : `💰 Confirm Payment (₹${tableTotal}) & Print Bill`}
                </button>
                ` : `
                <button class="btn btn-secondary btn-sm w-100 mt-2" onclick="printSingleHistoryBill('${o.id}')">🖨️ Reprint Receipt (${payModeLabel})</button>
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

async function confirmTablePaymentAndPrint(tableNo, defaultMode = "UPI") {
    const tableOrders = allOrders.filter(o => String(o.table) === String(tableNo) && o.paymentStatus !== "Paid");
    if (!tableOrders.length) return;

    // Detect if customer requested CASH or UPI
    const hasCashRequest = tableOrders.some(o => o.paymentMethod === "CASH" || o.paymentStatus === "Cash_Requested");
    const finalPaymentMode = hasCashRequest ? "CASH" : defaultMode;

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
            batch.update(ref, {
                paymentStatus: "Paid",
                paymentMethod: finalPaymentMode,
                status: "Ready"
            });
        });
        await batch.commit();
    }

    allOrders.forEach(o => {
        if (String(o.table) === String(tableNo) && o.paymentStatus !== "Paid") {
            o.paymentStatus = "Paid";
            o.paymentMethod = finalPaymentMode;
            o.status = "Ready";
        }
    });
    RoyalDB.saveOrders(allOrders);
    renderCounter();

    $("#cBillId").text(`#BILL-${Math.floor(1000 + Math.random() * 9000)}`);
    $("#cBillTable").text(`#${tableNo}`);
    $("#cBillDate").text(new Date().toLocaleDateString('en-IN'));
    $("#cBillMode").text(`PAID (${finalPaymentMode})`);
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
    const mode = o.paymentMethod === "CASH" ? "CASH" : "UPI";

    $("#cBillId").text(`#${o.id}`);
    $("#cBillTable").text(`#${o.table}`);
    $("#cBillDate").text(o.date || new Date().toLocaleDateString('en-IN'));
    $("#cBillMode").text(`PAID (${mode})`);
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

// Save Day Report to User-Chosen Folder with Separate CASH & UPI Data
$("#saveAndClearDayBtn").on("click", async () => {
    if (!allOrders.length) return alert("Aaj abhi koi order save karne ke liye nahi hai.");

    const todayStr = new Date().toISOString().split("T")[0];

    // Separate Cash & UPI Orders
    const cashOrders = allOrders.filter(o => o.paymentMethod === "CASH");
    const upiOrders = allOrders.filter(o => o.paymentMethod !== "CASH");

    const cashTotal = cashOrders.reduce((sum, o) => sum + (parseInt(o.total) || 0), 0);
    const upiTotal = upiOrders.reduce((sum, o) => sum + (parseInt(o.total) || 0), 0);
    const grandTotal = cashTotal + upiTotal;

    let csvRows = [];

    // 1. Summary Section
    csvRows.push(`"THE ROYAL CAFE - DAILY SALES REPORT (${todayStr})"`);
    csvRows.push(`"Total Cash Orders","${cashOrders.length}","Total Cash Collection (INR)","${cashTotal}"`);
    csvRows.push(`"Total UPI / Online Orders","${upiOrders.length}","Total UPI Collection (INR)","${upiTotal}"`);
    csvRows.push(`"Total Overall Orders","${allOrders.length}","GRAND TOTAL EARNING (INR)","${grandTotal}"`);
    csvRows.push("");

    // 2. Cash Payments Section
    csvRows.push(`"=== 1. CASH PAYMENTS DATA (ALAG HISAB) ==="`);
    csvRows.push("Order ID,Table No,Date,Time,Items,Amount (INR),Payment Mode,Payment Status");
    if (cashOrders.length === 0) {
        csvRows.push(`"No Cash Orders Today","","","","","0","CASH","-"`);
    } else {
        cashOrders.forEach(o => {
            const amt = parseInt(o.total) || 0;
            const itemsText = (o.items || []).map(i => `${i.name} (x${i.qty})`).join(" | ");
            csvRows.push(`"${o.id}","Table ${o.table}","${o.date || todayStr}","${o.time}","${itemsText}","${amt}","CASH","${o.paymentStatus || 'Unpaid'}"`);
        });
    }
    csvRows.push(`"","","","","TOTAL CASH COLLECTION","${cashTotal}","CASH",""`);
    csvRows.push("");

    // 3. UPI Payments Section
    csvRows.push(`"=== 2. UPI / ONLINE PAYMENTS DATA (ALAG HISAB) ==="`);
    csvRows.push("Order ID,Table No,Date,Time,Items,Amount (INR),Payment Mode,Payment Status");
    if (upiOrders.length === 0) {
        csvRows.push(`"No UPI Orders Today","","","","","0","UPI","-"`);
    } else {
        upiOrders.forEach(o => {
            const amt = parseInt(o.total) || 0;
            const itemsText = (o.items || []).map(i => `${i.name} (x${i.qty})`).join(" | ");
            csvRows.push(`"${o.id}","Table ${o.table}","${o.date || todayStr}","${o.time}","${itemsText}","${amt}","UPI","${o.paymentStatus || 'Unpaid'}"`);
        });
    }
    csvRows.push(`"","","","","TOTAL UPI COLLECTION","${upiTotal}","UPI",""`);

    const csvContent = "\uFEFF" + csvRows.join("\n"); // UTF-8 BOM for clean Excel opening
    const defaultFileName = `The_Royal_Cafe_Report_${todayStr}.csv`;
    let fileSaved = false;

    // Open Custom Folder Picker ("Save As" Dialog)
    if (window.showSaveFilePicker) {
        try {
            const fileHandle = await window.showSaveFilePicker({
                suggestedName: defaultFileName,
                types: [{
                    description: "Excel / CSV Sales Report",
                    accept: { "text/csv": [".csv"] }
                }]
            });
            const writable = await fileHandle.createWritable();
            await writable.write(csvContent);
            await writable.close();
            fileSaved = true;
        } catch (err) {
            if (err.name === "AbortError") {
                return; // User cancelled folder picker, do not clear history!
            }
            console.error("Folder Picker Error:", err);
        }
    }

    // Fallback download if browser doesn't support showSaveFilePicker
    if (!fileSaved) {
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = defaultFileName;
        link.click();
    }

    if (confirm(`✅ Report aapke chune hue folder mein save ho gayi hai!\n\n💵 Cash Collection: ₹${cashTotal}\n📱 UPI Collection: ₹${upiTotal}\n💰 Grand Total: ₹${grandTotal}\n\nKya ab aap kal ke liye saari purani history CLEAR (Reset) karna chahte hain?`)) {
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

        const newSig = fetched.map(o => `${o.id}:${o.paymentStatus}:${o.paymentMethod || ''}`).join("|");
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
