import { useState } from 'react';
import { useAuth } from '../../store/authStore';

interface AvatarProfile {
  name?: string | null;
  email: string;
  picture?: string | null;
}

export default function Avatar({ profile }: { profile?: AvatarProfile }) {
  const { user } = useAuth();
  const [failedImage, setFailedImage] = useState<string>();
  const person = profile ?? user;
  const initial = Array.from(person?.name?.trim() || person?.email || '')[0]?.toUpperCase() || 'W';
  const picture = person?.picture;

  return (
    <span className="avatar" aria-hidden="true">
      {picture && picture !== failedImage
        ? <img src={picture} alt="" referrerPolicy="no-referrer" onError={() => setFailedImage(picture)} />
        : initial}
    </span>
  );
}
