export function playerFailure(code: number): { kind: "unavailable" | "identity" | "playback"; message: string } {
  if (code === 100) return { kind: "unavailable", message: "Видео удалено или стало приватным. Выберите другой материал или проверьте оригинал." };
  if (code === 101 || code === 150) return { kind: "unavailable", message: "Автор запретил встроенное воспроизведение. Посмотреть материал можно на YouTube, если он доступен в вашей сети." };
  if (code === 153) return { kind: "identity", message: "YouTube не получил сведения об источнике запроса. Проверьте настройки приватности браузера или откройте оригинал." };
  if (code === 2) return { kind: "playback", message: "YouTube не принял параметры видео. Попробуйте открыть оригинальную публикацию." };
  if (code === 5) return { kind: "playback", message: "Браузер не смог воспроизвести видео. Попробуйте повторить запуск или открыть оригинал." };
  return { kind: "playback", message: "Воспроизведение не удалось. Доступность зависит от YouTube, браузера и вашей сети." };
}
