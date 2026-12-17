import { NuevaClave } from '../Formularios';

export const metadata = { title: 'Elegí tu contraseña', robots: { index: false } };

// Invitación del propietario: el agente le dio acceso desde la ficha y elige su contraseña acá.
export default function Pagina() {
  return <NuevaClave titulo="Elegí tu contraseña para entrar" destino="/mi-cuenta?bienvenida=propietario#propiedades" />;
}
