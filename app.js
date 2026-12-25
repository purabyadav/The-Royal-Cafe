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
                <img src="${item.img}" alt="${item.name}">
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

    if (!liveDB) {
        tableLiveOrders.push(order);
        updateTableSessionUI(tableLiveOrders);
    }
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

    if (latestOrder.status === "Ready") {
        $("#orderStatusBadge").text("✅ Ready");
        $("#orderStatusMessage").text(`Table #${tableNo}: Aapka order taiyar hai! Khana khatam hone par neeche bill button dabayein.`);
    } else if (latestOrder.status === "Preparing") {
        $("#orderStatusBadge").text("👨‍🍳 Preparing");
        $("#orderStatusMessage").text(`Table #${tableNo}: Aapka order ban raha hai.`);
    } else {
        $("#orderStatusBadge").text("⌛ Pending");
        $("#orderStatusMessage").text(`Table #${tableNo}: Aapka order counter par pahunch gaya hai.`);
    }

    const sig = ordersList.map(o => `${o.id}:${o.status}`).join("|");
    if (lastStatusSig && sig !== lastStatusSig) {
        if (RoyalDB.playCustomerBell) RoyalDB.playCustomerBell();
    }
    lastStatusSig = sig;
}

$("#requestBillBtn").on("click", () => {
    const activeUnpaid = tableLiveOrders.filter(o => o.paymentStatus !== "Paid");
    if (!activeUnpaid.length) return;

    const { grandTotal } = getCombinedTableSummary(activeUnpaid);
    const upiParams = `pa=${encodeURIComponent(CAFE_UPI_ID)}&pn=${encodeURIComponent(CAFE_UPI_NAME)}&am=${grandTotal}&cu=INR&tn=${encodeURIComponent("Table " + tableNo + " Bill")}`;
    const standardUpiUrl = `upi://pay?${upiParams}`;
    const qrApiUrl = ["https:/", "api." + "qrserver." + "com", "v1", "create-qr-code", "?size=220x220&data=" + encodeURIComponent(standardUpiUrl)].join("/");
    $("#payModalTable").text(tableNo);
    $("#payModalAmount").text(grandTotal);
    $("#dynamicUpiQrImg").attr("src", qrApiUrl);

    $("#payPhonePeBtn").attr("href", `phonepe://pay?${upiParams}`);
    $("#payGPayBtn").attr("href", `tez://upi/pay?${upiParams}`);
    $("#payPaytmBtn").attr("href", `paytmmp://pay?${upiParams}`);
    $("#payNaviBtn").attr("href", standardUpiUrl);

    $("#upiPaymentModal").removeClass("d-none");
});

$("#iHavePaidBtn").on("click", async () => {
    $("#verifyingPaymentBox").removeClass("d-none");
    $("#iHavePaidBtn").prop("disabled", true).text("Waiting for Counter...");

    const activeUnpaid = tableLiveOrders.filter(o => o.paymentStatus !== "Paid");
    if (liveDB) {
        for (const o of activeUnpaid) {
            try {
                await liveDB.collection("orders").doc(o.id).update({ paymentStatus: "Verifying" });
            } catch (e) {
                console.error(e);
            }
        }
    }
});

function showFinalPaidBill(paidOrdersList) {
    const { items, grandTotal } = getCombinedTableSummary(paidOrdersList);
    $("#billTableNo").text(`#${tableNo}`);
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
    ctx.fillText("PAYMENT SUCCESSFUL - PAYMENT DONE", 210, 37);

    ctx.fillStyle = "#111111";
    ctx.font = "bold 20px Georgia";
    ctx.fillText("THE ROYAL CAFE", 210, 78);
    ctx.font = "12px Arial";
    ctx.fillText("Vijay Nagar, Indore (M.P.) | PAID RECEIPT", 210, 98);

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
    link.download = `RoyalCafe_Table${tableNo}_Bill.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
});

$("#closeFinalBillBtn").on("click", () => {
    $("#customerBillModal").addClass("d-none");
    tableLiveOrders = [];
    lastStatusSig = "";
    $("#iHavePaidBtn").prop("disabled", false).text("✅ I Have Paid");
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
