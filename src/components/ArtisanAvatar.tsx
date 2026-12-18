import React, { useEffect, useState } from 'react';
import { getArtisanInitials } from '../utils/format';

interface ArtisanAvatarProps {
  photo?: string;
  name: string;
  sizeClass?: string;
  textClass?: string;
  className?: string;
  lazy?: boolean;
}

export const ArtisanAvatar: React.FC<ArtisanAvatarProps> = ({
  photo,
  name,
  sizeClass = 'w-9 h-9',
  textClass = 'text-xs',
  className = '',
  lazy = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photo]);

  const initials = getArtisanInitials(name);
  const showPhoto = Boolean(photo) && !imgFailed;

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden flex items-center justify-center shrink-0 select-none ${
        showPhoto
          ? 'bg-white'
          : 'bg-[#F97316] text-white font-bold tracking-tight'
      } ${className}`}
    >
      {showPhoto ? (
        <img
          src={photo}
          alt={name}
          loading={lazy ? 'lazy' : undefined}
          decoding={lazy ? 'async' : undefined}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className={textClass}>{initials}</span>
      )}
    </div>
  );
};
