// En la demo, Bootstrap (menús, ventanas y avisos) va dentro del mismo app.js.
// La app lo busca en window.bootstrap, igual que en el servidor (/vendor/bootstrap.bundle.min.js).
import * as bootstrap from 'bootstrap';

window.bootstrap = bootstrap;
