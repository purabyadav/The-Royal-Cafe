const CAFE_UPI_ID = "8871280184@ybl";
const CAFE_UPI_NAME = "The Royal Cafe";

let cart = {};
let selectedCat = "All";
let searchQuery = "";
let tableNo = new URLSearchParams(window.location.search).get("table") || "1";
let sessionOrderIds = JSON.parse(localStorage.getItem(`royal_session_orders_t${tableNo}`) || "[]");
let tableLiveOrders = [];
let lastStatusSig = "";
let paymentCompletedShown = false;

const liveDB = (typeof firebase !== "undefined" && firebase.apps.length) ? firebase.firestore() : null;

$("#welcomeTableBadge").text(`Table #${tableNo}`);
$("#headerTableBadge").text(`Table #${tableNo}`);
$("#tableInput").val(tableNo);

$("#enterMenuBtn").on("click", () => {
    const entered = $("#tableInput").val().trim();
    if (entered) {
        tableNo = entered;
        sessionOrderIds = JSON.parse(localStorage.getItem(`royal_session_orders_t${tableNo}`) || "[]");
        listenToTableOrders();
    }
    $("#headerTableBadge").text(`Table #${tableNo}`);
    $("#welcomeoverlay").addClass("d-none");
});

function renderCategories() {
    const cats = ["All", "Tea & Coffee", "Snacks", "Fast Food"];
    $("#categoryButtonsContainer").html(cats.map(c => `
        <button class="cat-pill-btn ${selectedCat === c ? 'active' : ''}" onclick="setCategory('${c}')">${c}</button>
    `).join(""));
}

function setCategory(cat) {
    selectedCat = cat;
    renderCategories();
    renderMenuGrid();
}

$("#menuSearchInput").on("input", function () {
    searchQuery = this.value.toLowerCase();
    renderMenuGrid();
});

function renderMenuGrid() {
    const filtered = RoyalDB.menuItems.filter(item => {
        const matchCat = selectedCat === "All" || item.category === selectedCat;
        const matchSearch = item.name.toLowerCase().includes(searchQuery);
        return matchCat && matchSearch;
    });

    $("#menuCardsGrid").html(filtered.map(item => `
        <div class="col-6 col-md-4">
            <div class="menu-item-card">
                <img src="${item.img}" alt="${item.name}" loading="lazy" decoding="async"> 
                <div class="menu-card-body">
                    <div>
                        <span class="badge bg-dark text-warning mb-1" style="font-size:0.7rem;">${item.category}</span>
                        <h4 class="mb-1">${item.name}</h4>
                        <div class="text-warning fw-semibold">₹${item.price}</div>
                    </div>
                    <div class="qty-control">
                        <button onclick="changeQty('${item.id}', -1)">-</button>
                        <span>${cart[item.id] ? cart[item.id].qty : 0}</span>
                        <button onclick="changeQty('${item.id}', 1)">+</button>
                    </div>
                </div>
            </div>
        </div>
    `).join(""));
}

function changeQty(id, delta) {
    const item = RoyalDB.menuItems.find(i => String(i.id) === String(id));
    if (!item) return;
    if (!cart[id]) cart[id] = { ...item, qty: 0 };
    cart[id].qty += delta;
    if (cart[id].qty <= 0) delete cart[id];
    renderMenuGrid();
    updateBottomCart();
}

function updateBottomCart() {
    const items = Object.values(cart);
    const count = items.reduce((s, i) => s + i.qty, 0);
    const total = items.reduce((s, i) => s + i.price * i.qty, 0);

    if (count > 0) {
        $("#fixedCartBar").removeClass("d-none");
        $("#cartCountBadge").text(`${count} Items`);
        $("#cartTotalAmount").text(total);
    } else {
        $("#fixedCartBar").addClass("d-none");
    }
}

document.querySelectorAll("[data-open-modal]").forEach(btn => {
    btn.addEventListener("click", () => {
        $(`#${btn.getAttribute("data-open-modal")}`).removeClass("d-none");
    });
});

document.querySelectorAll("[data-close-modal]").forEach(btn => {
    btn.addEventListener("click", () => {
        $(`#${btn.getAttribute("data-close-modal")}`).addClass("d-none");
    });
});

$("#addExtraItemBtn").on("click", () => {
    const name = $("#extraItemName").val().trim();
    const price = parseInt($("#extraItemPrice").val());
    if (!name || !price) return alert("Naam aur Price dono dalein!");
    const id = "EXTRA-" + Date.now();
    cart[id] = { id, name, price, qty: 1 };
    $("#extraItemName").val("");
    $("#extraItemPrice").val("");
    $("#customItemModal").addClass("d-none");
    updateBottomCart();
});

$("#placeOrderBtn").on("click", async () => {
    const items = Object.values(cart);
    if (!items.length) return;

    const order = {
        id: "ORD-" + Math.floor(1000 + Math.random() * 9000),
        table: String(tableNo),
        items: items,
        total: parseInt($("#cartTotalAmount").text()),
        date: new Date().toLocaleDateString('en-IN'),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: "Pending",
        paymentStatus: "Unpaid",
        paymentMethod: "Pending",
        timestamp: Date.now()
    };

    const orders = RoyalDB.getOrders();
    orders.unshift(order);
    RoyalDB.saveOrders(orders);

    sessionOrderIds.push(order.id);
    localStorage.setItem(`royal_session_orders_t${tableNo}`, JSON.stringify(sessionOrderIds));
    paymentCompletedShown = false;

    if (liveDB) {
        try {
            await liveDB.collection("orders").doc(order.id).set(order);
        } catch (err) {
            console.error("Firebase Order Error:", err);
        }
    }

    cart = {};
    renderMenuGrid();
    updateBottomCart();

    tableLiveOrders.push(order);
    updateTableSessionUI(tableLiveOrders);
});

function getCombinedTableSummary(ordersList) {
    const mergedMap = {};
    let grandTotal = 0;

    ordersList.forEach(o => {
        grandTotal += (parseInt(o.total) || 0);
        (o.items || []).forEach(item => {
            const key = `${item.name}-${item.price}`;
            if (!mergedMap[key]) {
                mergedMap[key] = { name: item.name, price: item.price, qty: 0 };
            }
            mergedMap[key].qty += item.qty;
        });
    });

    return { items: Object.values(mergedMap), grandTotal };
}

function updateTableSessionUI(ordersList) {
    if (!ordersList || !ordersList.length) {
        $("#liveorderTracker").addClass("d-none");
        return;
    }

    const allPaid = ordersList.every(o => o.paymentStatus === "Paid");
    if (allPaid) {
        $("#paymentChoiceModal").addClass("d-none");
        $("#cashPaymentModal").addClass("d-none");
        $("#upiPaymentModal").addClass("d-none");
        $("#verifyingPaymentBox").addClass("d-none");
        if (!paymentCompletedShown) {
            paymentCompletedShown = true;
            showFinalPaidBill(ordersList);
            if (RoyalDB.playCustomerBell) RoyalDB.playCustomerBell();
        }
        return;
    }

    const { grandTotal } = getCombinedTableSummary(ordersList);
    const latestOrder = ordersList[0];

    $("#liveorderTracker").removeClass("d-none");
    $("#activeBillAmount").text(`₹${grandTotal}`);

    const isCashRequested = ordersList.some(o => o.paymentStatus === "Cash_Requested");

    if (isCashRequested) {
        $("#orderStatusBadge").text("💵 Cash Payment Requested");
        $("#orderStatusMessage").text(`Table #${tableNo}: Aapki Cash Payment request counter par bhej di gayi hai! Kripya counter par aakar payment kar dein.`);
    } else if (latestOrder.status === "Ready") {
        $("#orderStatusBadge").text("✅ Ready");
        $("#orderStatusMessage").text(`Table #${tableNo}: Aapka order taiyar hai! Khana khatam hone par neeche bill button dabayein.`);
    } else if (latestOrder.status === "Preparing") {
        $("#orderStatusBadge").text("👨‍🍳 Preparing");
        $("#orderStatusMessage").text(`Table #${tableNo}: Aapka order ban raha hai.`);
    } else {
        $("#orderStatusBadge").text("⌛ Pending");
        $("#orderStatusMessage").text(`Table #${tableNo}: Aapka order counter par pahunch gaya hai.`);
    }

    const sig = ordersList.map(o => `${o.id}:${o.status}:${o.paymentStatus}`).join("|");
    if (lastStatusSig && sig !== lastStatusSig) {
        if (RoyalDB.playCustomerBell) RoyalDB.playCustomerBell();
    }
    lastStatusSig = sig;
}

// Step 1: "I Have Done / Please Give Me a Bill" -> Open Cash vs UPI Selection Modal
$("#requestBillBtn").on("click", () => {
    const activeUnpaid = tableLiveOrders.filter(o => o.paymentStatus !== "Paid");
    if (!activeUnpaid.length) {
        alert("Pehle kam se kam ek order karein!");
        return;
    }

    const { grandTotal } = getCombinedTableSummary(activeUnpaid);
    $("#choiceModalTable").text(tableNo);
    $("#choiceModalAmount").text(grandTotal);
    $("#paymentChoiceModal").removeClass("d-none");
});

// Step 2A: Customer Selects CASH Payment
$("#chooseCashPayBtn").on("click", async () => {
    const activeUnpaid = tableLiveOrders.filter(o => o.paymentStatus !== "Paid");
    if (!activeUnpaid.length) return;

    const { grandTotal } = getCombinedTableSummary(activeUnpaid);
    $("#paymentChoiceModal").addClass("d-none");
    $("#cashModalTable").text(tableNo);
    $("#cashModalAmount").text(grandTotal);
    $("#cashPaymentModal").removeClass("d-none");

    // Update Local Storage
    const localOrders = RoyalDB.getOrders();
    localOrders.forEach(o => {
        if (activeUnpaid.some(u => u.id === o.id)) {
            o.paymentMethod = "CASH";
            o.paymentStatus = "Cash_Requested";
        }
    });
    RoyalDB.saveOrders(localOrders);

    // Update Firebase Live Counter
    if (liveDB) {
        for (const o of activeUnpaid) {
            try {
                await liveDB.collection("orders").doc(o.id).update({
                    paymentMethod: "CASH",
                    paymentStatus: "Cash_Requested",
                    cashRequestTime: Date.now()
                });
            } catch (e) {
                console.error("Cash Request Update Error:", e);
            }
        }
    }
});

// Helper function to open UPI Modal
function openUpiQrModal() {
    const activeUnpaid = tableLiveOrders.filter(o => o.paymentStatus !== "Paid");
    if (!activeUnpaid.length) return;

    const { grandTotal } = getCombinedTableSummary(activeUnpaid);
    const upiParams = `pa=${encodeURIComponent(CAFE_UPI_ID)}&pn=${encodeURIComponent(CAFE_UPI_NAME)}&am=${grandTotal}&cu=INR&tn=${encodeURIComponent("Table " + tableNo + " Bill")}`;
    const standardUpiUrl = `upi://pay?${upiParams}`;
    const qrApiUrl = ["https:/", "quickchart." + "io", "qr?size=220&text=" + encodeURIComponent(standardUpiUrl)].join("/");

    $("#payModalTable").text(tableNo);
    $("#payModalAmount").text(grandTotal);

    document.getElementById("dynamicUpiQrImg").src = qrApiUrl;
    document.getElementById("payPhonePeBtn").href = `phonepe://pay?${upiParams}`;
    document.getElementById("payGPayBtn").href = `tez://upi/pay?${upiParams}`;
    document.getElementById("payPaytmBtn").href = `paytmmp://pay?${upiParams}`;
    document.getElementById("payNaviBtn").href = standardUpiUrl;

    $("#paymentChoiceModal").addClass("d-none");
    $("#cashPaymentModal").addClass("d-none");
    $("#upiPaymentModal").removeClass("d-none");
}

// Step 2B: Customer Selects UPI Payment (or switches from Cash to UPI)
$("#chooseUpiPayBtn").on("click", openUpiQrModal);
$("#switchToUpiBtn").on("click", openUpiQrModal);

$("#iHavePaidBtn").on("click", async () => {
    $("#verifyingPaymentBox").removeClass("d-none");
    const paidBtn = document.getElementById("iHavePaidBtn");
    paidBtn.disabled = true;
    paidBtn.innerText = "Waiting for Counter...";

    const activeUnpaid = tableLiveOrders.filter(o => o.paymentStatus !== "Paid");
    if (liveDB) {
        for (const o of activeUnpaid) {
            try {
                await liveDB.collection("orders").doc(o.id).update({
                    paymentMethod: "UPI",
                    paymentStatus: "Verifying"
                });
            } catch (e) {
                console.error(e);
            }
        }
    }
});

function showFinalPaidBill(paidOrdersList) {
    const { items, grandTotal } = getCombinedTableSummary(paidOrdersList);
    const payMode = (paidOrdersList[0] && paidOrdersList[0].paymentMethod === "CASH") ? "CASH" : "UPI";

    $("#billTableNo").text(`#${tableNo}`);
    $("#billPaymentMode").text(payMode);
    $("#billDate").text(new Date().toLocaleDateString('en-IN'));
    $("#billTime").text(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    $("#billGrandTotal").text(`₹${grandTotal}`);

    $("#billItemsTableBody").html(items.map(i => `
        <tr>
            <td>${i.name}</td>
            <td style="text-align:center;">${i.qty}</td>
            <td style="text-align:right;">₹${i.price}</td>
            <td style="text-align:right;"><strong>₹${i.price * i.qty}</strong></td>
        </tr>
    `).join(""));

    $("#customerBillModal").removeClass("d-none");

    sessionOrderIds = [];
    localStorage.removeItem(`royal_session_orders_t${tableNo}`);
    $("#liveorderTracker").addClass("d-none");
}

$("#saveBillToGalleryBtn").on("click", () => {
    const { items, grandTotal } = getCombinedTableSummary(tableLiveOrders);
    const payMode = (tableLiveOrders[0] && tableLiveOrders[0].paymentMethod === "CASH") ? "CASH" : "UPI";

    const canvas = document.createElement("canvas");
    const rowHeight = 28;
    canvas.width = 420;
    canvas.height = 310 + (items.length * rowHeight);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#065f46";
    ctx.fillRect(20, 15, 380, 34);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px Arial";
    ctx.textAlign = "center";
    ctx.fillText(`PAYMENT SUCCESSFUL (${payMode}) - DONE`, 210, 37);

    ctx.fillStyle = "#111111";
    ctx.font = "bold 20px Georgia";
    ctx.fillText("THE ROYAL CAFE", 210, 78);
    ctx.font = "12px Arial";
    ctx.fillText(`Vijay Nagar, Indore (M.P.) | PAID (${payMode})`, 210, 98);

    ctx.textAlign = "left";
    ctx.fillText(`Table: #${tableNo}`, 25, 130);
    ctx.textAlign = "right";
    ctx.fillText(`Date: ${new Date().toLocaleDateString('en-IN')}`, 395, 130);

    ctx.beginPath();
    ctx.moveTo(25, 145);
    ctx.lineTo(395, 145);
    ctx.stroke();

    let y = 170;
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "left";
    ctx.fillText("Item", 25, y);
    ctx.textAlign = "right";
    ctx.fillText("Qty x Rate = Total", 395, y);

    y += 25;
    ctx.font = "13px Arial";
    items.forEach(i => {
        ctx.textAlign = "left";
        ctx.fillText(i.name, 25, y);
        ctx.textAlign = "right";
        ctx.fillText(`${i.qty} x ₹${i.price} = ₹${i.price * i.qty}`, 395, y);
        y += rowHeight;
    });

    ctx.beginPath();
    ctx.moveTo(25, y);
    ctx.lineTo(395, y);
    ctx.stroke();

    y += 30;
    ctx.font = "bold 18px Arial";
    ctx.textAlign = "left";
    ctx.fillText("GRAND TOTAL PAID:", 25, y);
    ctx.textAlign = "right";
    ctx.fillText(`₹${grandTotal}`, 395, y);

    y += 35;
    ctx.font = "12px Arial";
    ctx.textAlign = "center";
    ctx.fillText("Thank You For Dining With Us!", 210, y);

    const link = document.createElement("a");
    link.download = `RoyalCafe_Table${tableNo}_${payMode}_Bill.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
});

$("#closeFinalBillBtn").on("click", () => {
    $("#customerBillModal").addClass("d-none");
    tableLiveOrders = [];
    lastStatusSig = "";
    const paidBtn = document.getElementById("iHavePaidBtn");
    paidBtn.disabled = false;
    paidBtn.innerText = "✅ I Have Paid";
});

function listenToTableOrders() {
    if (!liveDB) return;
    liveDB.collection("orders")
        .where("table", "==", String(tableNo))
        .onSnapshot(snapshot => {
            const matched = [];
            snapshot.forEach(doc => {
                const data = doc.data();
                if (sessionOrderIds.includes(data.id)) {
                    matched.push(data);
                }
            });
            matched.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            tableLiveOrders = matched;
            updateTableSessionUI(tableLiveOrders);
        });
}

renderCategories();
renderMenuGrid();
listenToTableOrders();
