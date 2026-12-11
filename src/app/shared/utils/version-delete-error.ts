import { HttpErrorResponse } from '@angular/common/http';

export function versionDeleteError(error: HttpErrorResponse): string {
  if (error.status === 409) {
    return 'La versión tiene vínculos registrados.';
  }
  if (error.status === 403) {
    return 'Tu perfil no tiene permiso para eliminar versiones.';
  }
  if (error.status === 404) {
    return 'La versión ya no está disponible.';
  }
  return 'No se pudo eliminar la versión. Inténtalo de nuevo más tarde.';
}
