import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { teamAPI } from '../lib/api';
import { 
  CaretLeft, 
  Shield, 
  Users, 
  Crown,
  SignOut,
  Warning
} from '@phosphor-icons/react';

export default function TeamDetailPage() {
  const { teamId } = useParams();
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  
  const [team, setTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchTeamData();
  }, [teamId]);

  const fetchTeamData = async () => {
    try {
      const [teamRes, membersRes] = await Promise.all([
        teamAPI.get(teamId),
        teamAPI.getMembers(teamId),
      ]);
      setTeam(teamRes.data);
      setMembers(membersRes.data);
    } catch (err) {
      setError('Team not found');
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveTeam = async () => {
    if (!window.confirm('Are you sure you want to leave this team?')) return;
    
    setLeaving(true);
    try {
      await teamAPI.leave(teamId);
      updateUser({ team_id: null, role: 'player' });
      navigate('/teams');
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to leave team');
    } finally {
      setLeaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!team) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Warning size={48} className="text-enemy mx-auto mb-4" />
          <p className="text-enemy mb-4">{error || 'Team not found'}</p>
          <Link to="/teams" className="glow-btn px-4 py-2">
            Back to Teams
          </Link>
        </div>
      </div>
    );
  }

  const isLeader = team.leader_id === user?.id;
  const isMember = user?.team_id === teamId;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <Link to="/teams" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Back to Teams</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        {/* Team Header */}
        <div className="tactical-panel p-6 mb-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-primary/20 border border-primary flex items-center justify-center">
                <Shield size={32} className="text-primary" />
              </div>
              <div>
                <span className="text-sm text-primary font-mono">[{team.tag}]</span>
                <h1 className="font-heading text-2xl">{team.name}</h1>
                {team.description && (
                  <p className="text-text-secondary mt-1">{team.description}</p>
                )}
              </div>
            </div>
            
            {isMember && !isLeader && (
              <button
                onClick={handleLeaveTeam}
                disabled={leaving}
                className="glow-btn glow-btn-danger px-4 py-2 text-xs flex items-center gap-2"
                data-testid="leave-team-btn"
              >
                <SignOut size={16} />
                {leaving ? 'LEAVING...' : 'LEAVE TEAM'}
              </button>
            )}
          </div>
        </div>

        {/* Members */}
        <div className="tactical-panel p-4">
          <h2 className="font-heading text-lg mb-4 flex items-center gap-2">
            <Users size={20} className="text-ally" />
            MEMBERS ({members.length})
          </h2>
          
          <div className="space-y-2">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between p-3 bg-background border border-white/10"
                data-testid={`member-${member.id}`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-panels border border-white/10 flex items-center justify-center">
                    <span className="font-heading text-sm">
                      {member.callsign?.charAt(0).toUpperCase() || '?'}
                    </span>
                  </div>
                  <div>
                    <p className="font-heading">{member.callsign}</p>
                    <p className="text-xs text-text-secondary">{member.email}</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  {member.id === team.leader_id && (
                    <span className="flex items-center gap-1 text-xs text-neutral">
                      <Crown size={14} />
                      LEADER
                    </span>
                  )}
                  {member.id === user?.id && (
                    <span className="text-xs text-primary">(YOU)</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Join button for non-members */}
        {!isMember && !user?.team_id && (
          <div className="mt-6">
            <button
              onClick={async () => {
                try {
                  await teamAPI.join(teamId);
                  window.location.reload();
                } catch (err) {
                  alert(err.response?.data?.detail || 'Failed to join');
                }
              }}
              className="glow-btn w-full py-3 text-sm"
              data-testid="join-team-btn"
            >
              JOIN THIS TEAM
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
