import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EMPTY, Subject, catchError, startWith, switchMap, timer } from 'rxjs';

import { PacientesApiService } from '../../../core/services/pacientes-api';
import { Paciente } from '../../../shared/models/paciente.model';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-historial-lista',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './historial-lista.html',
  styleUrl: './historial-lista.css',
})
export class HistorialLista {
  private pacientesService = inject(PacientesApiService);

  private consultas = new Subject<void>();

  busqueda = '';

  pagina = 1;
  limite = 10;

  pacientes = signal<Paciente[]>([]);
  totalPacientes = signal(0);
  totalPaginas = signal(0);

  cargando = signal(true);
  mensajeError = signal('');

  constructor() {
    this.consultas
      .pipe(
        startWith(undefined),

        switchMap(() => {
          this.cargando.set(true);
          this.mensajeError.set('');

          return timer(250).pipe(
            switchMap(() =>
              this.pacientesService.listarPacientes(
                this.busqueda,
                'todos',
                this.pagina,
                this.limite,
              ),
            ),

            catchError((error) => {
              this.pacientes.set([]);
              this.totalPacientes.set(0);
              this.totalPaginas.set(0);
              this.mensajeError.set(mensajeErrorApi(error));
              this.cargando.set(false);

              return EMPTY;
            }),
          );
        }),

        takeUntilDestroyed(),
      )
      .subscribe((resultado) => {
        const ultimaPagina = Math.max(resultado.paginacion.totalPaginas, 1);

        if (this.pagina > ultimaPagina) {
          this.pagina = ultimaPagina;
          this.cargarPacientes();
          return;
        }

        this.pacientes.set(resultado.pacientes);
        this.totalPacientes.set(resultado.paginacion.total);
        this.totalPaginas.set(resultado.paginacion.totalPaginas);

        this.cargando.set(false);
      });
  }

  cargarPacientes(): void {
    this.consultas.next();
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.cargarPacientes();
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas()) {
      return;
    }

    this.pagina = pagina;
    this.cargarPacientes();
  }
}
