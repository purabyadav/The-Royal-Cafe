const RoyalDB = {
  menuItems: [
    { id: 1, name: "Tea", price: 20, category: "Tea & Coffee", img: "images/tea.jpg" },
    { id: 2, name: "Simple Coffee", price: 20, category: "Tea & Coffee", img: "images/simple-coffee.jpg" },
    { id: 3, name: "Hot Coffee", price: 40, category: "Tea & Coffee", img: "images/hot-coffee.jpg" },
    { id: 4, name: "Cold Coffee", price: 50, category: "Tea & Coffee", img: "images/cold-coffee.jpg" },
    { id: 5, name: "Poha", price: 20, category: "Snacks", img: "images/poha.jpg" },
    { id: 6, name: "Samosa", price: 20, category: "Snacks", img: "images/samosa.jpg" },
    { id: 7, name: "Veg Samosa", price: 50, category: "Snacks", img: "images/veg-samosa.jpg" },
    { id: 8, name: "French Fries", price: 60, category: "Snacks", img: "images/french-fries.jpg" },
    { id: 9, name: "Sandwich", price: 50, category: "Fast Food", img: "images/sandwich.jpg" },
    { id: 10, name: "Burger", price: 50, category: "Fast Food", img: "images/burger.jpg" },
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

  playBell() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(587.33, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.log("Audio blocked until user clicks screen:", e);
    }
  }
};
