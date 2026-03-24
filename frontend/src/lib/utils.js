import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins}m`;
}

export function formatCountdown(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function getGameTypeLabel(type) {
  const labels = {
    ctf: 'Capture The Flag',
    domination: 'Domination',
    attack_defend: 'Attack / Defend',
    sector_control: 'Sector Control',
    custom: 'Custom Scenario',
  };
  return labels[type] || type;
}

export function getStatusColor(status) {
  const colors = {
    scheduled: 'text-neutral',
    active: 'text-primary',
    paused: 'text-ally',
    ended: 'text-text-secondary',
  };
  return colors[status] || 'text-text-primary';
}

export function getPOIIcon(type) {
  const icons = {
    flag: '🚩',
    domination: '⬡',
    objective: '◎',
    bomb_site: '💣',
    respawn: '↻',
    supply_drop: '📦',
    vip: '★',
  };
  return icons[type] || '●';
}

export function getFactionColor(faction) {
  const colors = {
    Alpha: { bg: 'bg-ally/20', border: 'border-ally', text: 'text-ally' },
    Bravo: { bg: 'bg-enemy/20', border: 'border-enemy', text: 'text-enemy' },
  };
  return colors[faction] || { bg: 'bg-neutral/20', border: 'border-neutral', text: 'text-neutral' };
}

export function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Distance in meters
}
