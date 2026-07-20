import { useNavigate } from 'react-router-dom';
import type { UserProfile } from '../api/client';

interface Props {
  user: UserProfile & { isAdmin?: boolean } | null;
}

export default function ProfileScreen({ user }: Props) {
  const navigate = useNavigate();

  if (!user) {
    return (
      <div className="p-4">
        <p className="opacity-60">Not logged in</p>
      </div>
    );
  }

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-6">Profile</h1>

      <div className="p-4 rounded-xl mb-4" style={{ backgroundColor: 'var(--card-bg)' }}>
        {user.photoUrl && (
          <img
            src={user.photoUrl}
            alt="avatar"
            className="w-16 h-16 rounded-full mb-3"
          />
        )}
        <h2 className="text-lg font-semibold">
          {user.firstName} {user.lastName}
        </h2>
        {user.username && (
          <p className="text-sm opacity-60">@{user.username}</p>
        )}
      </div>

      <div className="p-4 rounded-xl mb-4" style={{ backgroundColor: 'var(--card-bg)' }}>
        <h3 className="text-sm font-medium mb-2 opacity-60">Account Info</h3>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="opacity-60">Telegram ID</span>
            <span>{user.telegramId}</span>
          </div>
          <div className="flex justify-between">
            <span className="opacity-60">Balance</span>
            <span className="font-medium">{parseFloat(user.balance).toLocaleString()} ETB</span>
          </div>
        </div>
      </div>

      {user.isAdmin && (
        <button
          onClick={() => navigate('/admin')}
          className="w-full p-4 rounded-xl mb-4 text-left font-semibold"
          style={{ backgroundColor: 'var(--card-bg)' }}
        >
          🛡️ Admin Dashboard
        </button>
      )}
    </div>
  );
}
