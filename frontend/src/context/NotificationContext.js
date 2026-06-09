import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

const NotificationContext = createContext(null);

// Notification types with icons and colors
const NOTIFICATION_TYPES = {
  game_started: { icon: '🎮', color: 'primary', title: 'Game Started' },
  game_paused: { icon: '⏸️', color: 'neutral', title: 'Game Paused' },
  game_ended: { icon: '🏁', color: 'ally', title: 'Game Ended' },
  zone_captured_ally: { icon: '🛡️', color: 'ally', title: 'Zone Captured' },
  zone_captured_enemy: { icon: '⚠️', color: 'enemy', title: 'Zone Lost' },
  broadcast: { icon: '📢', color: 'primary', title: 'Broadcast' },
  mission_new: { icon: '🎯', color: 'neutral', title: 'New Mission' },
  mission_team: { icon: '👥', color: 'ally', title: 'Team Mission' },
  default: { icon: '🔔', color: 'primary', title: 'Notification' }
};

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [pushPermission, setPushPermission] = useState('default');
  const [pushEnabled, setPushEnabled] = useState(false);

  // Check push notification permission on mount
  useEffect(() => {
    if ('Notification' in window) {
      setPushPermission(Notification.permission);
      setPushEnabled(Notification.permission === 'granted');
    }
  }, []);

  // Request push notification permission
  const requestPushPermission = useCallback(async () => {
    if (!('Notification' in window)) {
      console.log('This browser does not support notifications');
      return false;
    }

    try {
      const permission = await Notification.requestPermission();
      setPushPermission(permission);
      setPushEnabled(permission === 'granted');
      return permission === 'granted';
    } catch (err) {
      console.error('Error requesting notification permission:', err);
      return false;
    }
  }, []);

  // Show browser push notification
  const showPushNotification = useCallback((title, body, options = {}) => {
    if (!pushEnabled || !('Notification' in window)) return;

    try {
      const notification = new Notification(title, {
        body,
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        tag: options.tag || `warops-${Date.now()}`,
        requireInteraction: false,
        silent: false,
        ...options
      });

      notification.onclick = () => {
        window.focus();
        notification.close();
        if (options.onClick) options.onClick();
      };

      // Auto close after 5 seconds
      setTimeout(() => notification.close(), 5000);
    } catch (err) {
      console.error('Error showing notification:', err);
    }
  }, [pushEnabled]);

  // Show in-app toast notification
  const showToast = useCallback((type, message, options = {}) => {
    const config = NOTIFICATION_TYPES[type] || NOTIFICATION_TYPES.default;
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    const newToast = {
      id,
      type,
      message,
      title: options.title || config.title,
      icon: config.icon,
      color: config.color,
      timestamp: new Date().toISOString(),
      duration: options.duration || 5000
    };

    setToasts(prev => [newToast, ...prev.slice(0, 4)]);

    // Auto remove toast
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, newToast.duration);

    return id;
  }, []);

  // Combined notification - shows both push and toast
  const notify = useCallback((type, message, options = {}) => {
    const config = NOTIFICATION_TYPES[type] || NOTIFICATION_TYPES.default;
    
    // Show in-app toast
    const toastId = showToast(type, message, options);

    // Show browser push if enabled and app is not focused
    if (pushEnabled && document.hidden) {
      showPushNotification(
        options.title || config.title,
        message,
        { tag: type, ...options }
      );
    }

    return toastId;
  }, [showToast, showPushNotification, pushEnabled]);

  // Remove a specific toast
  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Clear all toasts
  const clearToasts = useCallback(() => {
    setToasts([]);
  }, []);

  const value = {
    toasts,
    pushEnabled,
    pushPermission,
    requestPushPermission,
    showToast,
    showPushNotification,
    notify,
    removeToast,
    clearToasts
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}

export default NotificationContext;
