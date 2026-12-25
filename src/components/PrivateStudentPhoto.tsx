import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { downloadStudentPhoto } from '@/lib/privateMedia';

type Props = { path: string; alt: string; className?: string };

export function PrivateStudentPhoto({ path, alt, className }: Props) {
  const { user } = useAuth();
  const [revision, retry] = useState(0);
  const [visible, setVisible] = useState(() => !document.hidden);
  const [result, setResult] = useState<{ key: string; url: string | null }>();
  const key = JSON.stringify([user?.id, path, revision, visible]);

  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    setResult(undefined);
    if (!visible || !user?.id || user.is_anonymous) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    void downloadStudentPhoto(path, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = blob ? URL.createObjectURL(blob) : null;
      setResult({ key, url: objectUrl });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, url: null });
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [key, path, visible, user?.id, user?.is_anonymous]);

  if (!visible || !user || user.is_anonymous) return null;
  if (result?.key !== key) return <span role="status">Abrindo foto…</span>;
  if (!result.url) return <button type="button" onClick={() => retry(r => r + 1)}>Foto indisponível. Tentar novamente</button>;
  return <img src={result.url} alt={alt} className={className} onError={() => setResult({ key, url: null })} />;
}
