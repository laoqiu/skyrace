import { useEffect, useRef, useState } from 'react';
import { api } from './api';

function request(key) {
  const [route, round] = key.split('/');
  return api(route, round ? { round: Number(round) } : {});
}

// Keep the displayed game independent from the requested one. At most one upcoming
// recording is prefetched, without building any frames until the viewer needs it.
export function useReplay(key) {
  const [record, setRecord] = useState();
  const [failure, setFailure] = useState();
  const [attempt, setAttempt] = useState(0);
  const upcoming = useRef();

  function preload(round) {
    if (!round || navigator.connection?.saveData) return;
    const target = 'replay/' + round;
    if (target === key || upcoming.current?.key === target) return;
    const promise = request(target);
    upcoming.current = { key: target, promise };
    promise.catch(() => {
      if (upcoming.current?.promise === promise) upcoming.current = null;
    });
  }

  useEffect(() => {
    setFailure(null);
    if (!key) {
      upcoming.current = null;
      setRecord(null);
      return;
    }
    if (record?.key === key && record.value) return;
    let cancelled = false;
    let timer;
    const prefetched = upcoming.current?.key === key ? upcoming.current.promise : null;
    upcoming.current = null;
    function load(promise) {
      promise
        .then((value) => {
          if (!cancelled) setRecord({ key, value });
        })
        .catch((e) => {
          if (cancelled) return;
          if (key.startsWith('replay/') && e.message === '对局不存在') {
            setRecord({ key, missing: true });
          } else if (key === 'demo') {
            timer = setTimeout(() => load(request(key)), 5000);
          } else {
            setFailure({ key, message: e.message });
          }
        });
    }
    load(prefetched ?? request(key));
    return () => {
      clearTimeout(timer);
      cancelled = true;
    };
  }, [key, attempt]);

  return {
    record,
    setRecord,
    preload,
    failure: failure?.key === key ? failure?.message : null,
    retry: () => setAttempt((n) => n + 1),
  };
}
