// Lo que framer-motion necesita para animar (con `layoutId` para las insignias que se abren en grande). Va aparte para
// que `ArcadeMotion` lo descargue después de pintar la página: el primer pintado no espera a las animaciones.
import { domMax } from "framer-motion";

export default domMax;
