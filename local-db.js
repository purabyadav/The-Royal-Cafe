const RoyalDB = {
  menuItems: [
    { id: 1, name: "Tea", price: 20, category: "Tea & Coffee", img: "images/tea.jpg" },
    { id: 2, name: "Simple Coffee", price: 20, category: "Tea & Coffee", img: "images/simple-coffee.jpg" },
    { id: 3, name: "Hot Coffee", price: 40, category: "Tea & Coffee", img: "images/hot-coffee.jpg" },
    { id: 4, name: "Cold Coffee", price: 50, category: "Tea & Coffee", img: "images/cold-coffee.jpg" },
    { id: 5, name: "Poha", price: 20, category: "Snacks", img: "images/poha.jpg" },
    { id: 6, name: "Samosa", price: 20, category: "Snacks", img: "images/samosa.jpg" },
    { id: 7, name: "Bake Samosa", price: 50, category: "Snacks", img: "images/bake-samosa.jpg" },
    { id: 8, name: "French Fries", price: 60, category: "Snacks", img: "images/french-fries.jpg" },
    { id: 9, name: "Grilled Sandwich", price: 50, category: "Fast Food", img: "images/grilled-sandwich.jpg" },
    { id: 10, name: "Cheese Burger", price: 50, category: "Fast Food", img: "images/cheese-burger.jpg" },
    { id: 11, name: "White Sauce Pasta", price: 80, category: "Fast Food", img: "images/white-sauce-pasta.jpg" },
    { id: 12, name: "Farmhouse Pizza", price: 100, category: "Fast Food", img: "images/farmhouse-pizza.jpg" }
  ],

  getOrders() {
    try {
      return JSON.parse(localStorage.getItem("royal_cafe_orders")) || [];
    } catch (e) {
      return [];
    }
  },

  saveOrders(orders) {
    localStorage.setItem("royal_cafe_orders", JSON.stringify(orders));
  },

  // 1. मैनेजर काउंटर के लिए तेज़ और लंबी अलर्ट रिंगटोन (लगभग 2.2 सेकंड)
  playCounterBell() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const notes = [
        { freq: 880, start: 0, dur: 0.25 },
        { freq: 1108.73, start: 0.28, dur: 0.25 },
        { freq: 1318.51, start: 0.56, dur: 0.45 },
        { freq: 1046.5, start: 1.15, dur: 0.25 },
        { freq: 1318.51, start: 1.45, dur: 0.65 }
      ];

      notes.forEach(n => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(n.freq, ctx.currentTime + n.start);
        gain.gain.setValueAtTime(0.9, ctx.currentTime + n.start);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + n.start);
        osc.stop(ctx.currentTime + n.start + n.dur);
      });
    } catch (e) {
      console.log("Counter audio blocked until screen click:", e);
    }
  },

  // 2. कस्टमर के फ़ोन के लिए मीडियम और प्यारी "Ting-Tong" रिंगटोन
  playCustomerBell() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const notes = [
        { freq: 783.99, start: 0, dur: 0.35 },
        { freq: 587.33, start: 0.35, dur: 0.55 }
      ];

      notes.forEach(n => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(n.freq, ctx.currentTime + n.start);
        gain.gain.setValueAtTime(0.45, ctx.currentTime + n.start);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + n.start);
        osc.stop(ctx.currentTime + n.start + n.dur);
      });
    } catch (e) {
      console.log("Customer audio blocked:", e);
    }
  },

  // पुराने बटन (Test Bell आदि) के लिए बैकअप
  playBell() {
    this.playCounterBell();
  }
};
