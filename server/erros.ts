/** Erro com mensagem já pronta para mostrar ao usuário. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public campos?: Record<string, string>,
  ) {
    super(message);
  }
}

export const naoEncontrado = (o = 'Registro') => new HttpError(404, `${o} não encontrado.`);
export const proibido = () => new HttpError(403, 'Você não tem permissão para esta ação.');
export const naoAutenticado = () => new HttpError(401, 'Sessão expirada. Faça login novamente.');
