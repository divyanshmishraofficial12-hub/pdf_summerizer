/**
 * Theme & UI Transitions Handler
 */
export const UI = {
  // Switch between main panels
  switchView(viewName) {
    // Nav Items
    const navItems = document.querySelectorAll('.nav-menu .nav-item');
    navItems.forEach(item => {
      if (item.getAttribute('data-view') === viewName) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // Panels
    const panels = document.querySelectorAll('.main-content .view-panel');
    panels.forEach(panel => {
      const panelId = `${viewName}-view`;
      if (panel.id === panelId) {
        panel.classList.add('active');
      } else {
        panel.classList.remove('active');
      }
    });
  },

  // Setup Sidebar navigation links
  initNavigation() {
    const navItems = document.querySelectorAll('.nav-menu .nav-item');
    navItems.forEach(item => {
      item.addEventListener('click', () => {
        const view = item.getAttribute('data-view');
        if (view) this.switchView(view);
      });
    });
  },

  // Create and show Toast notifications
  showToast(message, type = 'info', duration = 3000) {
    // Check if toast container exists
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.style.cssText = `
        position: fixed;
        bottom: 2rem;
        right: 2rem;
        display: flex;
        flex-direction: column;
        gap: 0.8rem;
        z-index: 9999;
      `;
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = 'glass-card';
    
    // Icon based on type
    let iconClass = 'fa-circle-info';
    let borderAccent = 'rgba(6, 182, 212, 0.4)';
    let color = '#a5f3fc';

    if (type === 'success') {
      iconClass = 'fa-circle-check';
      borderAccent = 'rgba(16, 185, 129, 0.4)';
      color = '#a7f3d0';
    } else if (type === 'error') {
      iconClass = 'fa-circle-exclamation';
      borderAccent = 'rgba(244, 63, 94, 0.4)';
      color = '#fecdd3';
    } else if (type === 'warning') {
      iconClass = 'fa-triangle-exclamation';
      borderAccent = 'rgba(245, 158, 11, 0.4)';
      color = '#fde68a';
    }

    toast.style.cssText = `
      padding: 0.9rem 1.4rem;
      border: 1px solid ${borderAccent};
      color: ${color};
      display: flex;
      align-items: center;
      gap: 0.8rem;
      font-size: 0.9rem;
      font-weight: 500;
      min-width: 250px;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.4);
      animation: toast-slide-in 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
      transition: opacity 0.3s ease, transform 0.3s ease;
    `;

    // Add CSS Keyframe animation dynamically if not present
    if (!document.getElementById('toast-animation-styles')) {
      const styles = document.createElement('style');
      styles.id = 'toast-animation-styles';
      styles.textContent = `
        @keyframes toast-slide-in {
          from { transform: translateX(100%) translateY(10px); opacity: 0; }
          to { transform: translateX(0) translateY(0); opacity: 1; }
        }
      `;
      document.head.appendChild(styles);
    }

    toast.innerHTML = `<i class="fa-solid ${iconClass}"></i> <span>${message}</span>`;
    container.appendChild(toast);

    // Remove toast
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }
};
