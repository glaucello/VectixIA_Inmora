export interface OpcionesMigracion {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  carpeta?: string;
  log?: (m: string) => void;
}

export function seguridadConexion(host: string): { ssl: object } | { allowPublicKeyRetrieval: boolean };

export function migrar(o: OpcionesMigracion): Promise<string[]>;
