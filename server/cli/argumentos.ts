import readline from 'node:readline';

/** Lê "--chave valor" e "--flag" de process.argv. */
export function lerArgumentos(argv = process.argv.slice(2)) {
  const opcoes: Record<string, string | true> = {};
  const posicionais: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [chave, valorInline] = a.slice(2).split('=', 2);
      if (valorInline !== undefined) opcoes[chave] = valorInline;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) opcoes[chave] = argv[++i];
      else opcoes[chave] = true;
    } else {
      posicionais.push(a);
    }
  }
  return { opcoes, posicionais };
}

export async function perguntar(pergunta: string, oculto = false): Promise<string> {
  if (!process.stdin.isTTY) throw new Error(`Entrada interativa indisponível; informe o valor por parâmetro (${pergunta}).`);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (oculto) {
    // Não ecoa os caracteres digitados da senha.
    const rlInterno = rl as unknown as { _writeToOutput: (s: string) => void };
    rlInterno._writeToOutput = (s: string) => {
      if (s.startsWith(pergunta)) process.stdout.write(s);
      else if (s.includes('\n') || s.includes('\r')) process.stdout.write('\n');
    };
  }
  return new Promise((resolve) => {
    rl.question(pergunta, (resposta) => {
      rl.close();
      resolve(resposta.trim());
    });
  });
}
