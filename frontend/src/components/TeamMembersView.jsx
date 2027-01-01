import React, { useState, useEffect, useCallback } from 'react';
import { apiFetch, readApiError } from '../api';
import {
  Users,
  UserPlus,
  Trash2,
  Shield,
  Plus,
  RefreshCw,
  CheckCircle,
  AlertTriangle
} from 'lucide-react';

const ALL_ROLES = ['VIEWER', 'ANALYST', 'ADMIN', 'OWNER'];
const ADMIN_ASSIGNABLE_ROLES = ['VIEWER', 'ANALYST', 'ADMIN'];

export default function TeamMembersView({
  activeTeam,
  currentUserEmail,
  onTeamCreated
}) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busyUserId, setBusyUserId] = useState(null);

  // Add existing user by email
  const [existingEmail, setExistingEmail] = useState('');
  const [existingRole, setExistingRole] = useState('ANALYST');
  const [addingExisting, setAddingExisting] = useState(false);

  // Create new user account and add to team
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('ANALYST');
  const [creatingUser, setCreatingUser] = useState(false);

  // Create new team (OWNER only)
  const [newTeamName, setNewTeamName] = useState('');
  const [creatingTeam, setCreatingTeam] = useState(false);

  const actorRole = activeTeam?.role || null;
  const isOwner = actorRole === 'OWNER';
  const canManage = actorRole === 'ADMIN' || actorRole === 'OWNER';
  const assignableRoles = isOwner ? ALL_ROLES : ADMIN_ASSIGNABLE_ROLES;

  const activeOwnerCount = members.filter(m => m.role === 'OWNER' && m.enabled).length;

  const loadMembers = useCallback(async () => {
    if (!activeTeam?.id) {
      setMembers([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch(`/api/teams/${activeTeam.id}/members`);
      if (!res.ok) {
        throw new Error(await readApiError(res, `Unable to load team members (${res.status})`));
      }
      const data = await res.json();
      setMembers(Array.isArray(data) ? data : []);
    } catch (err) {
      setMembers([]);
      setError(err.message || 'Unable to load team members.');
    } finally {
      setLoading(false);
    }
  }, [activeTeam?.id]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleAddExistingMember = async (e) => {
    e.preventDefault();
    if (!activeTeam?.id || addingExisting) return;
    setError('');
    setFeedback('');
    setAddingExisting(true);
    try {
      const res = await apiFetch(`/api/teams/${activeTeam.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: existingEmail.trim(),
          role: existingRole
        })
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, `Unable to add member (${res.status})`));
      }
      const added = await res.json();
      setExistingEmail('');
      setFeedback(`Added ${added.email} as ${added.role}.`);
      await loadMembers();
    } catch (err) {
      setError(err.message || 'Unable to add member.');
    } finally {
      setAddingExisting(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!activeTeam?.id || creatingUser) return;
    setError('');
    setFeedback('');
    setCreatingUser(true);
    try {
      const res = await apiFetch(`/api/teams/${activeTeam.id}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newUserEmail.trim(),
          password: newUserPassword,
          role: newUserRole
        })
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, `Unable to create user (${res.status})`));
      }
      const created = await res.json();
      setNewUserEmail('');
      setNewUserPassword('');
      setFeedback(`Created account ${created.email} and added as ${created.role}.`);
      await loadMembers();
    } catch (err) {
      setError(err.message || 'Unable to create user.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleUpdateMember = async (member, updates) => {
    if (!activeTeam?.id || busyUserId !== null) return;
    setError('');
    setFeedback('');
    setBusyUserId(member.userId);
    try {
      const res = await apiFetch(`/api/teams/${activeTeam.id}/members/${member.userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, `Unable to update member (${res.status})`));
      }
      const updated = await res.json();
      setFeedback(`Updated ${updated.email} (${updated.role}, ${updated.enabled ? 'Active' : 'Disabled'}).`);
      await loadMembers();
    } catch (err) {
      setError(err.message || 'Unable to update member.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRemoveMember = async (member) => {
    if (!activeTeam?.id || busyUserId !== null) return;
    setError('');
    setFeedback('');
    setBusyUserId(member.userId);
    try {
      const res = await apiFetch(`/api/teams/${activeTeam.id}/members/${member.userId}`, {
        method: 'DELETE'
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, `Unable to remove member (${res.status})`));
      }
      setFeedback(`Removed ${member.email} from ${activeTeam.name}.`);
      await loadMembers();
    } catch (err) {
      setError(err.message || 'Unable to remove member.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!isOwner || creatingTeam) return;
    setError('');
    setFeedback('');
    setCreatingTeam(true);
    try {
      const res = await apiFetch('/api/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newTeamName.trim() })
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, `Unable to create team (${res.status})`));
      }
      const createdTeam = await res.json();
      setNewTeamName('');
      setFeedback(`Created team "${createdTeam.name}".`);
      if (onTeamCreated) {
        await onTeamCreated(createdTeam);
      }
    } catch (err) {
      setError(err.message || 'Unable to create team.');
    } finally {
      setCreatingTeam(false);
    }
  };

  const roleBadgeClass = (role) => {
    if (role === 'OWNER') return 'badge badge-purple';
    if (role === 'ADMIN') return 'badge badge-cyan';
    if (role === 'ANALYST') return 'badge badge-success';
    return 'badge badge-neutral';
  };

  if (!activeTeam) {
    return (
      <div className="page-container">
        <div className="cyber-card" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
          No active team selected. Sign in with an account belonging to a team to view memberships.
        </div>
      </div>
    );
  }

  return (
    <div className="page-container" style={{ maxWidth: '1080px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1.25rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#ffffff', letterSpacing: '-0.02em', marginBottom: '0.25rem' }}>
            Team Members & Access
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Managing <strong style={{ color: '#ffffff' }}>{activeTeam.name}</strong> (Team #{activeTeam.id}) • Your role:{' '}
            <span className={roleBadgeClass(actorRole)} style={{ fontSize: '0.72rem' }}>{actorRole}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={loadMembers}
          disabled={loading}
          className="btn btn-secondary"
          style={{ fontSize: '0.82rem', padding: '0.45rem 0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <RefreshCw size={14} className={loading ? 'spin' : undefined} /> Refresh Members
        </button>
      </div>

      {error && (
        <div role="alert" style={{ padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--accent-rose)', background: 'rgba(239, 68, 68, 0.12)', color: '#fca5a5', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={16} color="#ef4444" style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div role="status" style={{ padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid rgba(34, 197, 94, 0.4)', background: 'rgba(34, 197, 94, 0.1)', color: '#86efac', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle size={16} color="#22c55e" style={{ flexShrink: 0 }} />
          <span>{feedback}</span>
        </div>
      )}

      {!canManage && (
        <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'rgba(255,255,255,0.03)', color: 'var(--text-secondary)', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Shield size={16} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
          <span>Read-only access: only ADMIN or OWNER members can add users, change roles, or remove members.</span>
        </div>
      )}

      {/* Members Table */}
      <div className="cyber-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Users size={18} color="var(--accent-cyan)" />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
              Current Members ({members.length})
            </h3>
          </div>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            Only accounts belonging to this team are listed.
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="cyber-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                {canManage && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const isSelf = currentUserEmail && member.email?.toLowerCase() === currentUserEmail.toLowerCase();
                const isMemberOwner = member.role === 'OWNER';
                const isLastActiveOwner = isMemberOwner && member.enabled && activeOwnerCount <= 1;
                const lockedForAdmin = !isOwner && isMemberOwner;
                const disabled = busyUserId === member.userId || lockedForAdmin;

                return (
                  <tr key={member.userId}>
                    <td>
                      <div style={{ fontWeight: 600, color: '#ffffff' }}>
                        {member.email}
                        {isSelf && (
                          <span style={{ marginLeft: '0.45rem', fontSize: '0.68rem', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                            (You)
                          </span>
                        )}
                      </div>
                    </td>

                    <td>
                      {canManage && !lockedForAdmin ? (
                        <select
                          aria-label={`Role for ${member.email}`}
                          value={member.role}
                          disabled={disabled}
                          onChange={(e) => handleUpdateMember(member, { role: e.target.value })}
                          className="form-select"
                          style={{ padding: '0.28rem 0.6rem', fontSize: '0.78rem' }}
                          title={isLastActiveOwner ? 'The last active OWNER cannot be demoted.' : 'Change member role'}
                        >
                          {assignableRoles.map(role => (
                            <option
                              key={role}
                              value={role}
                              disabled={isLastActiveOwner && role !== 'OWNER'}
                            >
                              {role}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={roleBadgeClass(member.role)} style={{ fontSize: '0.72rem' }}>
                          {member.role}
                        </span>
                      )}
                    </td>

                    <td>
                      <span className={`badge ${member.enabled ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '0.72rem' }}>
                        {member.enabled ? 'Active' : 'Disabled'}
                      </span>
                    </td>

                    {canManage && (
                      <td style={{ textAlign: 'right' }}>
                        {lockedForAdmin ? (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>OWNER protected</span>
                        ) : (
                          <div style={{ display: 'inline-flex', gap: '0.45rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              disabled={disabled || (isLastActiveOwner && member.enabled)}
                              onClick={() => handleUpdateMember(member, { enabled: !member.enabled })}
                              className="btn btn-secondary"
                              style={{ padding: '0.28rem 0.6rem', fontSize: '0.74rem' }}
                              title={isLastActiveOwner && member.enabled ? 'The last active OWNER cannot be disabled.' : (member.enabled ? 'Disable membership' : 'Re-enable membership')}
                            >
                              {member.enabled ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              disabled={disabled || isLastActiveOwner}
                              onClick={() => handleRemoveMember(member)}
                              className="btn btn-secondary"
                              style={{
                                padding: '0.28rem 0.55rem',
                                fontSize: '0.74rem',
                                color: isLastActiveOwner ? 'var(--text-muted)' : 'var(--accent-rose)',
                                borderColor: isLastActiveOwner ? 'var(--border-subtle)' : 'rgba(239, 68, 68, 0.35)'
                              }}
                              title={isLastActiveOwner ? 'The last active OWNER cannot be removed.' : 'Remove member from team'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}

              {!loading && members.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 4 : 3} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No members found for this team.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Member Management Forms (ADMIN / OWNER) */}
      {canManage && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
          {/* Add Existing User by Email */}
          <form onSubmit={handleAddExistingMember} className="cyber-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.6rem' }}>
              <UserPlus size={18} color="var(--accent-cyan)" />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
                Add Existing Account by Email
              </h3>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
              Add an existing platform user by exact email address. Other teams&apos; accounts are never listed.
            </p>
            <div className="form-group">
              <label className="form-label" htmlFor="existing-member-email">Email Address</label>
              <input
                id="existing-member-email"
                type="email"
                required
                value={existingEmail}
                onChange={(e) => setExistingEmail(e.target.value)}
                placeholder="colleague@example.com"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="existing-member-role">Role</label>
              <select
                id="existing-member-role"
                value={existingRole}
                onChange={(e) => setExistingRole(e.target.value)}
                className="form-select"
              >
                {assignableRoles.map(role => (
                  <option key={role} value={role}>{role}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={addingExisting || !existingEmail.trim()}
              className="btn btn-primary"
              style={{ alignSelf: 'flex-start', fontSize: '0.82rem', padding: '0.45rem 0.9rem' }}
            >
              {addingExisting ? 'Adding...' : 'Add to Team'}
            </button>
          </form>

          {/* Create New User Account */}
          <form onSubmit={handleCreateUser} className="cyber-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.6rem' }}>
              <UserPlus size={18} color="var(--accent-emerald)" />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
                Create New User Account
              </h3>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
              Creates a new account (password 12–72 characters) and adds it directly to {activeTeam.name}.
            </p>
            <div className="form-group">
              <label className="form-label" htmlFor="new-user-email">Email Address</label>
              <input
                id="new-user-email"
                type="email"
                required
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="newuser@example.com"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="new-user-password">Temporary Password</label>
              <input
                id="new-user-password"
                type="password"
                required
                minLength={12}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Minimum 12 characters"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="new-user-role">Role</label>
              <select
                id="new-user-role"
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value)}
                className="form-select"
              >
                {assignableRoles.map(role => (
                  <option key={role} value={role}>{role}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={creatingUser || !newUserEmail.trim() || newUserPassword.length < 12}
              className="btn btn-primary"
              style={{ alignSelf: 'flex-start', fontSize: '0.82rem', padding: '0.45rem 0.9rem' }}
            >
              {creatingUser ? 'Creating...' : 'Create User'}
            </button>
          </form>
        </div>
      )}

      {/* Create New Team (OWNER only) */}
      {isOwner && (
        <form onSubmit={handleCreateTeam} className="cyber-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', borderColor: 'rgba(168, 85, 247, 0.35)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.6rem' }}>
            <Plus size={18} color="#c084fc" />
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
              Create New Team
            </h3>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
            OWNER-only: create an isolated team workspace. You will be added as its initial OWNER and switched to it automatically.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="form-group" style={{ flex: 1, minWidth: '240px', marginBottom: 0 }}>
              <label className="form-label" htmlFor="new-team-name">Team Name</label>
              <input
                id="new-team-name"
                type="text"
                required
                maxLength={120}
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="e.g. Red Team Lab"
                className="form-input"
              />
            </div>
            <button
              type="submit"
              disabled={creatingTeam || !newTeamName.trim()}
              className="btn btn-primary"
              style={{ fontSize: '0.82rem', padding: '0.5rem 1rem' }}
            >
              {creatingTeam ? 'Creating...' : 'Create Team'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
