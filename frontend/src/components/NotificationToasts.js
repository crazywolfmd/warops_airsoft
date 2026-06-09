import React from 'react';
import { X, Bell, Broadcast, Target, MapPin, Users, GameController, Pause, Flag } from '@phosphor-icons/react';
import { useNotifications } from '../context/NotificationContext';

const ICON_MAP = {
  game_started: GameController,
  game_paused: Pause,
  game_ended: Flag,
  zone_captured_ally: MapPin,
  zone_captured_enemy: MapPin,
  broadcast: Broadcast,
  mission_new: Target,
  mission_team: Users,
  default: Bell
};

const COLOR_MAP = {
  primary: 'border-primary bg-primary/10 text-primary',
  enemy: 'border-enemy bg-enemy/10 text-enemy',
  ally: 'border-ally bg-ally/10 text-ally',
  neutral: 'border-neutral bg-neutral/10 text-neutral'
};

export default function NotificationToasts() {
  const { toasts, removeToast } = useNotifications();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[100] space-y-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const Icon = ICON_MAP[toast.type] || ICON_MAP.default;
        const colorClass = COLOR_MAP[toast.color] || COLOR_MAP.primary;

        return (
          <div
            key={toast.id}
            className={`notification-toast pointer-events-auto tactical-panel p-3 border-l-4 ${colorClass} backdrop-blur-md shadow-lg`}
            data-testid={`toast-${toast.type}`}
          >
            <div className="flex items-start gap-3">
              <div className={`w-8 h-8 flex items-center justify-center rounded ${colorClass.replace('border-', 'bg-').replace(/\/10/g, '/20')}`}>
                <Icon size={18} weight="bold" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-heading text-sm text-white">{toast.title}</p>
                <p className="text-xs text-text-secondary mt-0.5 truncate">{toast.message}</p>
              </div>
              <button
                onClick={() => removeToast(toast.id)}
                className="text-text-secondary hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
