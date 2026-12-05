import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import {
  ActualizarUsuarioPayload,
  CrearUsuarioPayload,
  Rol,
  TipoSangre,
  Usuario,
  UsersService
} from '../../services/users';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './users.html'
})
export class UsersComponent implements OnInit {
  private router = inject(Router);
  private usersService = inject(UsersService);

  filtro = '';
  usuarios: Usuario[] = [];
  tiposSangre: TipoSangre[] = [];
  roles: Rol[] = [];
  cargando = true;
  guardando = false;

  modalCrearAbierto = false;
  modalEditarAbierto = false;
  usuarioEditando: Usuario | null = null;

  nuevoUsuario: CrearUsuarioPayload = {
    nombre_completo: '',
    password: '',
    ci: '',
    fecha_nacimiento: '',
    genero: 'M',
    telefono: '',
    correo: '',
    id_rol: 1,
    id_sangre: 1
  };

  formEdicion: ActualizarUsuarioPayload & { nro_usuario?: number } = {
    nombre_completo: '',
    ci: '',
    telefono: '',
    correo: '',
    genero: 'M',
    fecha_nacimiento: '',
    id_rol: 1,
    id_sangre: 1,
    password: ''
  };

  toast: { message: string; type: 'success' | 'error' } | null = null;

  //FUNCION ENCARGADA DE CARGAR CATALOGOS Y LISTADO AL INICIAR EL COMPONENTE
  ngOnInit(): void {
    this.cargarCatalogos();
    this.listarUsuarios();
  }

  //FUNCION ENCARGADA DE OBTENER TIPOS DE SANGRE Y ROLES DESDE EL BACKEND
  cargarCatalogos(): void {
    this.usersService.obtenerTiposSangre().subscribe({
      next: (data) => {
        this.tiposSangre = data ?? [];
        if (this.tiposSangre.length > 0 && !this.nuevoUsuario.id_sangre) {
          this.nuevoUsuario.id_sangre = this.tiposSangre[0].id_sangre;
        }
      },
      error: (err) => {
        console.error('Error al cargar tipos de sangre:', err);
      }
    });

    this.usersService.obtenerRoles().subscribe({
      next: (data) => {
        this.roles = data ?? [];
        if (this.roles.length > 0 && !this.nuevoUsuario.id_rol) {
          this.nuevoUsuario.id_rol = this.roles[0].id_rol;
        }
      },
      error: (err) => {
        console.error('Error al cargar roles:', err);
      }
    });
  }

  //FUNCION ENCARGADA DE RESOLVER EL ID DE ROL DE UN USUARIO PARA EL SELECTOR DE EDICION
  private resolverIdRol(usuario: Usuario): number {
    if (usuario.id_rol) {
      return usuario.id_rol;
    }
    const coincidencia = this.roles.find(
      (r) => r.nombre_rol.toLowerCase() === (usuario.nombre_rol ?? '').toLowerCase()
    );
    return coincidencia ? coincidencia.id_rol : (this.roles[0]?.id_rol ?? 1);
  }

  //FUNCION ENCARGADA DE RESOLVER EL ID DE SANGRE DE UN USUARIO PARA EL SELECTOR DE EDICION
  private resolverIdSangre(usuario: Usuario): number {
    if (usuario.id_sangre) {
      return usuario.id_sangre;
    }
    const coincidencia = this.tiposSangre.find(
      (s) =>
        s.tipo_sangre.toLowerCase() === (usuario.tipo_sangre ?? '').toLowerCase() &&
        s.factor_rh.toLowerCase() === (usuario.factor_rh ?? '').toLowerCase()
    );
    return coincidencia ? coincidencia.id_sangre : (this.tiposSangre[0]?.id_sangre ?? 1);
  }

  //FUNCION ENCARGADA DE FILTRAR USUARIOS POR NOMBRE, CI, ROL O CORREO
  get usuariosFiltrados(): Usuario[] {
    const lista = this.usuarios ?? [];
    const texto = (this.filtro ?? '').toLowerCase().trim();

    if (!texto) {
      return lista;
    }

    return lista.filter((u) =>
      (u.nombre_completo ?? '').toLowerCase().includes(texto) ||
      (u.ci ?? '').toLowerCase().includes(texto) ||
      (u.nombre_rol ?? '').toLowerCase().includes(texto) ||
      (u.correo ?? '').toLowerCase().includes(texto)
    );
  }

  //FUNCION ENCARGADA DE OBTENER EL LISTADO ACTUALIZADO DE USUARIOS
  listarUsuarios(): void {
    this.cargando = true;

    this.usersService
      .obtenerUsuarios()
      .pipe(finalize(() => (this.cargando = false)))
      .subscribe({
        next: (data) => {
          this.usuarios = data ?? [];
        },
        error: (err) => {
          console.error(err);
          this.usuarios = [];
          this.mostrarToast('Error al cargar usuarios', 'error');
        }
      });
  }

  //FUNCION ENCARGADA DE NAVEGAR A LA RUTA DE REGISTRO ADMINISTRATIVO
  irRegistrar(): void {
    this.router.navigate(['/registrar-administrativo']);
  }

  //FUNCION ENCARGADA DE ABRIR EL MODAL DE CREACION CON VALORES POR DEFECTO DE CATALOGO
  abrirModalCrear(): void {
    this.nuevoUsuario = {
      nombre_completo: '',
      password: '',
      ci: '',
      fecha_nacimiento: '',
      genero: 'M',
      telefono: '',
      correo: '',
      id_rol: this.roles[0]?.id_rol ?? 1,
      id_sangre: this.tiposSangre[0]?.id_sangre ?? 1
    };
    this.modalCrearAbierto = true;
  }

  //FUNCION ENCARGADA DE CERRAR EL MODAL DE CREACION DE USUARIO
  cerrarModalCrear(): void {
    this.modalCrearAbierto = false;
  }

  //FUNCION ENCARGADA DE ENVIAR EL REGISTRO DE UN NUEVO USUARIO DESDE EL MODAL
  guardarNuevoUsuario(): void {
    if (
      !this.nuevoUsuario.nombre_completo.trim() ||
      !this.nuevoUsuario.password.trim() ||
      !this.nuevoUsuario.ci.trim() ||
      !this.nuevoUsuario.fecha_nacimiento
    ) {
      this.mostrarToast('Completa nombre, contraseña, CI y fecha de nacimiento', 'error');
      return;
    }

    this.guardando = true;
    const payload: CrearUsuarioPayload = {
      ...this.nuevoUsuario,
      nombre_completo: this.nuevoUsuario.nombre_completo.trim(),
      ci: this.nuevoUsuario.ci.trim(),
      telefono: this.nuevoUsuario.telefono?.trim() || null,
      correo: this.nuevoUsuario.correo?.trim() || null,
      id_rol: Number(this.nuevoUsuario.id_rol),
      id_sangre: Number(this.nuevoUsuario.id_sangre)
    };

    this.usersService
      .crearUsuario(payload)
      .pipe(finalize(() => (this.guardando = false)))
      .subscribe({
        next: () => {
          this.modalCrearAbierto = false;
          this.mostrarToast('Usuario registrado correctamente', 'success');
          this.listarUsuarios();
        },
        error: (err) => {
          const msg = err?.error?.detail || 'Error al registrar usuario';
          this.mostrarToast(msg, 'error');
        }
      });
  }

  //FUNCION ENCARGADA DE ABRIR EL MODAL DE EDICION CARGANDO LOS DATOS DEL USUARIO
  abrirModalEditar(usuario: Usuario): void {
    this.usuarioEditando = usuario;
    this.formEdicion = {
      nro_usuario: usuario.nro_usuario,
      nombre_completo: usuario.nombre_completo,
      ci: usuario.ci,
      telefono: usuario.telefono ?? '',
      correo: usuario.correo ?? '',
      genero: usuario.genero || 'M',
      fecha_nacimiento: usuario.fecha_nacimiento || '',
      id_rol: this.resolverIdRol(usuario),
      id_sangre: this.resolverIdSangre(usuario),
      password: ''
    };
    this.modalEditarAbierto = true;
  }

  //FUNCION ENCARGADA DE CERRAR EL MODAL DE EDICION DE USUARIO
  cerrarModalEditar(): void {
    this.modalEditarAbierto = false;
    this.usuarioEditando = null;
  }

  //FUNCION ENCARGADA DE GUARDAR LOS CAMBIOS DE UN USUARIO EXISTENTE
  guardarEdicionUsuario(): void {
    if (!this.formEdicion.nro_usuario) {
      return;
    }

    if (!this.formEdicion.nombre_completo?.trim()) {
      this.mostrarToast('El nombre completo es obligatorio', 'error');
      return;
    }

    this.guardando = true;
    const payload: ActualizarUsuarioPayload = {
      nombre_completo: this.formEdicion.nombre_completo.trim(),
      ci: this.formEdicion.ci?.trim(),
      telefono: this.formEdicion.telefono?.trim() || null,
      correo: this.formEdicion.correo?.trim() || null,
      genero: this.formEdicion.genero,
      fecha_nacimiento: this.formEdicion.fecha_nacimiento || undefined,
      id_rol: Number(this.formEdicion.id_rol),
      id_sangre: Number(this.formEdicion.id_sangre)
    };

    if (this.formEdicion.password && this.formEdicion.password.trim() !== '') {
      payload.password = this.formEdicion.password.trim();
    }

    this.usersService
      .actualizarUsuario(this.formEdicion.nro_usuario, payload)
      .pipe(finalize(() => (this.guardando = false)))
      .subscribe({
        next: () => {
          this.modalEditarAbierto = false;
          this.usuarioEditando = null;
          this.mostrarToast('Usuario actualizado correctamente', 'success');
          this.listarUsuarios();
        },
        error: (err) => {
          const msg = err?.error?.detail || 'Error al actualizar usuario';
          this.mostrarToast(msg, 'error');
        }
      });
  }

  //FUNCION ENCARGADA DE REGRESAR A LA PANTALLA PRINCIPAL
  irVolver(): void {
    this.router.navigate(['/home']);
  }

  //FUNCION ENCARGADA DE MOSTRAR UN MENSAJE TEMPORAL EN PANTALLA
  mostrarToast(message: string, type: 'success' | 'error' = 'success'): void {
    this.toast = { message, type };

    setTimeout(() => {
      this.toast = null;
    }, 3000);
  }

  //FUNCION ENCARGADA DE CONFIRMAR Y ELIMINAR LOGICAMENTE UN USUARIO
  eliminarUsuario(id: number): void {
    if (!confirm('¿Seguro que deseas eliminar este usuario?')) {
      return;
    }

    this.usersService.eliminarUsuario(id).subscribe({
      next: () => {
        this.usuarios = this.usuarios.filter((u) => u.nro_usuario !== id);
        this.mostrarToast('Usuario eliminado correctamente', 'success');
      },
      error: (err) => {
        const msg = err?.error?.detail || 'Error al eliminar usuario';
        this.mostrarToast(msg, 'error');
      }
    });
  }
}