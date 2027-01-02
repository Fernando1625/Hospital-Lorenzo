import {
    Component,
    inject,
    input,
    output,
    signal
} from '@angular/core';

import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { SesionService } from '../../core/services/sesion';

@Component({
    selector: 'app-navbar',
    standalone: true,
    imports: [RouterLink],
    templateUrl: './navbar.html',
    styleUrl: './navbar.css'
})
export class Navbar {
    private readonly router = inject(Router);
    private readonly sesionService = inject(SesionService);

    readonly usuarioActual = this.sesionService.usuarioActual;

    readonly menuAbierto = input(false);
    readonly alternarMenu = output<void>();
    readonly cerrando = signal(false);

    cambiarMenu(): void {
        this.alternarMenu.emit();
    }

    cerrarSesion(): void {
        if (this.cerrando()) {
            return;
        }

        this.cerrando.set(true);

        this.sesionService
            .revocarSesion()
            .pipe(
                finalize(() => {
                    this.cerrando.set(false);
                })
            )
            .subscribe({
                complete: () => {
                    void this.router.navigate(
                        ['/login'],
                        { replaceUrl: true }
                    );
                }
            });
    }
}