let csrfToken = '';
let aoExpirar: (() => void) | null = null;
let aoExigirTroca: (() => void) | null = null;

export function definirCsrf(token: string) {
  csrfToken = token;
}

/** Chamado quando a API responde 401 (sessão expirada ou encerrada pelo admin). */
export function aoExpirarSessao(fn: () => void) {
  aoExpirar = fn;
}

/** Chamado quando a API recusa o acesso porque a troca de senha obrigatória está pendente. */
export function aoExigirTrocaDeSenha(fn: () => void) {
  aoExigirTroca = fn;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public campos: Record<string, string> = {},
    public codigo?: string,
  ) {
    super(message);
  }
}

interface Opcoes {
  /** Não dispara o redirecionamento para o login em caso de 401. */
  silencioso?: boolean;
}

async function requisicao<T>(metodo: string, url: string, corpo?: unknown, opcoes: Opcoes = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  if (metodo !== 'GET') headers['X-CSRF-Token'] = csrfToken;

  let resposta: Response;
  try {
    resposta = await fetch(`/api${url}`, {
      method: metodo,
      headers,
      credentials: 'same-origin',
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Verifique sua internet.');
  }

  if (resposta.status === 204) return undefined as T;
  const dados = await resposta.json().catch(() => null);

  if (!resposta.ok) {
    if (resposta.status === 401 && !opcoes.silencioso) aoExpirar?.();
    if (resposta.status === 403 && dados?.codigo === 'TROCA_DE_SENHA') aoExigirTroca?.();
    throw new ApiError(resposta.status, dados?.erro ?? 'Erro inesperado. Tente novamente.', dados?.campos ?? {}, dados?.codigo);
  }
  return dados as T;
}

export const api = {
  get: <T>(url: string, opcoes?: Opcoes) => requisicao<T>('GET', url, undefined, opcoes),
  post: <T>(url: string, corpo: unknown = {}, opcoes?: Opcoes) => requisicao<T>('POST', url, corpo, opcoes),
  put: <T>(url: string, corpo: unknown) => requisicao<T>('PUT', url, corpo),
  patch: <T>(url: string, corpo: unknown) => requisicao<T>('PATCH', url, corpo),
  delete: <T>(url: string) => requisicao<T>('DELETE', url),
};

/** Envio multipart com progresso (fetch não informa o progresso do upload; por isso XMLHttpRequest). */
export function enviarArquivo<T>(url: string, dados: FormData, aoProgredir?: (fracao: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api${url}`);
    xhr.setRequestHeader('X-CSRF-Token', csrfToken);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) aoProgredir?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      const corpo = xhr.response;
      if (xhr.status >= 200 && xhr.status < 300) return resolve(corpo as T);
      if (xhr.status === 401) aoExpirar?.();
      if (xhr.status === 403 && corpo?.codigo === 'TROCA_DE_SENHA') aoExigirTroca?.();
      reject(new ApiError(xhr.status, corpo?.erro ?? 'Falha no envio do arquivo.', corpo?.campos ?? {}));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Sem conexão com o servidor. Verifique sua internet.'));
    xhr.send(dados);
  });
}

export function mensagemDeErro(err: unknown): string {
  return err instanceof Error ? err.message : 'Erro inesperado.';
}
