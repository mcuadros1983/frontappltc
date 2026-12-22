// src/components/tesoreria/BancoTesoreriaList.jsx
import { useState, useEffect, useCallback, useContext, useMemo } from "react";
import { Table, Container, Button, Form, Row, Col, Alert, Spinner, Modal } from "react-bootstrap";
import Contexts from "../../context/Contexts";
import NuevoMovimientoBanco from "./NuevoMovimientoBanco";
import NuevoMovimientoBancoIngreso from "./NuevoMovimientoBancoIngreso.js";
import OrdenPagoDetalleModal from "../comprasTesoreria/OrdenPagoDetalleModal.js";
import * as XLSX from "xlsx";
const apiUrl = process.env.REACT_APP_API_URL;

export default function BancoTesoreriaList() {
  const dataContext = useContext(Contexts.DataContext);
  const {
    proveedoresTabla = [],
    clientes = [],
    bancosTabla = [],
    bancos = [],
    empresaSeleccionada,
    categoriasEgresoTabla = [],
    categoriasEgreso = [],
    categoriasIngreso = [],
    proyectosTabla = [],
    // imputacionesContables = [],
    imputacionContableTabla = [],
  } = dataContext || {};

  // categorías desde contexto (nombre por id)
  const categorias = useMemo(
    () => (categoriasEgresoTabla?.length ? categoriasEgresoTabla : categoriasEgreso) || [],
    [categoriasEgresoTabla, categoriasEgreso]
  );

  const catById = useMemo(() => {
    const m = new Map();
    categorias.forEach((c) => m.set(Number(c.id), c));
    return m;
  }, [categorias]);

  // Categorías de ingreso por ID
  const catIngresoById = useMemo(() => {
    const m = new Map();

    (categoriasIngreso || []).forEach((c) => {
      m.set(Number(c.id), c);
    });

    return m;
  }, [categoriasIngreso]);

  // Clientes por ID
  const clienteById = useMemo(() => {
    const m = new Map();

    (clientes || []).forEach((c) => {
      m.set(
        Number(c.id),
        c
      );
    });

    return m;
  }, [clientes]);

  // Imputaciones contables por ID
  const imputacionById = useMemo(() => {
    const m = new Map();

    (imputacionContableTabla || []).forEach((i) => {
      m.set(Number(i.id), i);
    });

    return m;
  }, [imputacionContableTabla]);

  // Nombre de categoría o imputación contable
  const nombreCategoria = (mov) => {

    const esIngreso =
      String(mov?.tipo || "")
        .trim()
        .toLowerCase() === "ingreso";

    const categoriaId = esIngreso
      ? mov?.categoriaingreso_id
      : mov?.categoriaegreso_id;

    // 1. Prioridad: categoría de ingreso o egreso
    if (Number(categoriaId) > 0) {

      const categoria = esIngreso
        ? catIngresoById.get(Number(categoriaId))
        : catById.get(Number(categoriaId));

      const categoriaEmbebida = esIngreso
        ? mov?.categoriaingreso
        : mov?.categoriaegreso;

      return (
        categoriaEmbebida?.nombre ||
        categoriaEmbebida?.descripcion ||
        categoria?.nombre ||
        categoria?.descripcion ||
        `Categoría #${categoriaId}`
      );
    }

    // 2. Si no tiene categoría, utilizar imputación contable
    if (Number(mov?.imputacioncontable_id) > 0) {

      return (
        mov?.imputacioncontable?.descripcion ||
        imputacionById.get(
          Number(mov.imputacioncontable_id)
        )?.descripcion ||
        `Imputación #${mov.imputacioncontable_id}`
      );
    }

    // 3. Si no tiene ninguno de los dos datos
    return "";
  };

  // Proyectos (mostrar nombre)
  const projById = useMemo(() => {
    const m = new Map();
    (proyectosTabla || []).forEach((p) => m.set(Number(p.id), p));
    return m;
  }, [proyectosTabla]);
  const nombreProyecto = (m) =>
    m?.proyecto?.descripcion ||
    projById.get(Number(m.proyecto_id))?.descripcion ||
    "";

  // cache local de órdenes (por id)
  const [ordenesCache, setOrdenesCache] = useState({}); // { [ordenId]: orden }

  const [movs, setMovs] = useState([]);
  const [loading, setLoading] = useState(false);

  // eliminación
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [ordenTabla, setOrdenTabla] = useState({
    campo: "fecha",
    direccion: "asc",
  });
  // filtros
  const [bancoIdFiltro, setBancoIdFiltro] = useState("");
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");
  const [descFiltro, setDescFiltro] = useState("");
  const [catFiltro, setCatFiltro] = useState("");
  const [proveedorFiltro, setProveedorFiltro] = useState("");
  const [descripcionFiltro, setDescripcionFiltro] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState("");
  // modales
  const [showNuevo, setShowNuevo] = useState(false);
  const [showDetalle, setShowDetalle] = useState(false);
  const [movSeleccionado, setMovSeleccionado] = useState(null);
  const [showNuevoIngreso, setShowNuevoIngreso] = useState(false);
  const [showEditar, setShowEditar] = useState(false);
  const [movEditar, setMovEditar] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState(null);

  // const fmtMoney = (n) => `$${Number(n || 0).toFixed(2)}`;
  const fmtMoney = (n) =>
    `$${Number(n || 0).toLocaleString("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatFechaAR = (fecha) => {
    if (!fecha) return "";

    const soloFecha =
      String(fecha).split("T")[0];

    const partes =
      soloFecha.split("-");

    if (partes.length !== 3) {
      return fecha;
    }

    const [anio, mes, dia] = partes;

    return `${dia}/${mes}/${anio}`;
  };

  const buildQS = (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== "") qs.set(k, v);
    });
    return qs.toString();
  };

  // 🔁 Lista base de bancos: preferí bancosTabla; si está vacía, usá bancos
  const bancosAll = useMemo(
    () => (bancosTabla?.length ? bancosTabla : bancos) || [],
    [bancosTabla, bancos]
  );

  // 🔎 Si hay empresa -> bancos de esa empresa; si no, mostrar TODOS los bancos
  const bancosParaCombo = useMemo(() => {
    const eid = empresaSeleccionada?.id;
    if (!eid) return bancosAll;
    return bancosAll.filter((b) => Number(b.empresa_id) === Number(eid));
  }, [bancosAll, empresaSeleccionada?.id]);

  const loadMovs = useCallback(async (overrides = {}) => {
    try {
      setLoading(true);
      const desde = overrides.fechaDesde ?? fechaDesde;
      const hasta = overrides.fechaHasta ?? fechaHasta;
      const bancoFilt = overrides.bancoIdFiltro ?? bancoIdFiltro;

      // 👉 Si no hay empresa seleccionada, NO enviar empresa_id
      const qs = buildQS({
        empresa_id: empresaSeleccionada?.id || "",
        banco_id: bancoFilt || "",
        fecha_desde: desde || "",
        fecha_hasta: hasta || "",
        includeAnulados: "0",
      });

      const res = await fetch(`${apiUrl}/movimientos-banco-tesoreria?${qs}`, {
        credentials: "include",
      });
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];

      console.log(
        "🏦 MOVIMIENTOS BANCO:",
        list
      );

      console.log(
        "💰 INGRESOS BANCO:",
        list.filter(
          (m) =>
            String(m?.tipo || "")
              .toLowerCase() === "ingreso"
        )
      );

      console.log(
        "🔎 DETALLE INGRESOS:",
        list
          .filter(
            (m) =>
              String(m?.tipo || "")
                .toLowerCase() === "ingreso"
          )
          .map((m) => ({
            id: m.id,
            tipo: m.tipo,
            descripcion: m.descripcion,
            cliente_id: m.cliente_id,
            clienteId: m.clienteId,
            cliente: m.cliente,
            Cliente: m.Cliente,
            categoriaingreso_id: m.categoriaingreso_id,
            proveedor_id: m.proveedor_id,
          }))
      );

      list.sort((a, b) => {
        if (a.fecha === b.fecha) return a.id - b.id;
        return (a.fecha || "").localeCompare(b.fecha || "");
      });
      setMovs(list);

      // prefetch de órdenes relacionadas
      const ordenIds = [...new Set(list.map((m) => m.ordenpago_id).filter(Boolean))];
      const faltantes = ordenIds.filter((id) => !ordenesCache[id]);
      if (faltantes.length) {
        const fetched = await Promise.all(
          faltantes.map(async (id) => {
            try {
              const r = await fetch(`${apiUrl}/ordenes-pago/${id}`, { credentials: "include" });
              const j = await r.json();
              if (!r.ok) throw new Error(j?.error || `No se pudo obtener orden #${id}`);
              return [id, j];
            } catch (e) {
              console.warn("⚠️ fetch orden", id, e.message);
              return [id, null];
            }
          })
        );
        const asObj = Object.fromEntries(fetched.filter(([_, v]) => !!v));
        if (Object.keys(asObj).length) setOrdenesCache((prev) => ({ ...prev, ...asObj }));
      }
    } catch (err) {
      console.error("❌ Error al cargar movimientos de banco:", err);
      setMovs([]);
    } finally {
      setLoading(false);
    }
  }, [empresaSeleccionada?.id, fechaDesde, fechaHasta, bancoIdFiltro, ordenesCache]);

  useEffect(() => {
    loadMovs();
  }, [loadMovs]);

  const onAplicarFiltro = () => loadMovs();
  const onLimpiarFiltro = () => {

    setBancoIdFiltro("");
    setFechaDesde("");
    setFechaHasta("");
    setDescFiltro("");
    setCatFiltro("");
    setProveedorFiltro("");

    loadMovs({
      bancoIdFiltro: "",
      fechaDesde: "",
      fechaHasta: "",
    });
  };
  const movsFiltrados = useMemo(() => {

    return movs.filter((m) => {

      // ============================
      // DESCRIPCIÓN
      // ============================

      if (descFiltro.trim()) {

        const descripcion =
          String(m?.descripcion || "")
            .toLowerCase();

        const buscar =
          descFiltro
            .trim()
            .toLowerCase();

        if (!descripcion.includes(buscar)) {
          return false;
        }
      }


      // ============================
      // CATEGORÍA
      // ============================

      if (catFiltro) {

        if (
          Number(m?.categoriaegreso_id) !==
          Number(catFiltro)
        ) {
          return false;
        }
      }


      // ============================
      // PROVEEDOR
      // ============================

      if (proveedorFiltro) {

        const proveedorId =
          Number(proveedorFiltro);

        const ordenId =
          m?.ordenpago_id ||
          m?.ordenpago?.id;

        const orden =
          (
            ordenId &&
            ordenesCache[ordenId]
          ) ||
          m?.ordenpago ||
          null;

        const provId =
          orden?.proveedor_id ??
          m?.proveedor_id ??
          null;

        if (
          Number(provId) !==
          proveedorId
        ) {
          return false;
        }
      }


      return true;
    });

  }, [
    movs,
    descFiltro,
    catFiltro,
    proveedorFiltro,
    ordenesCache,
  ]);

  // Totales del listado (período filtrado)
  const {
    ingresosTotal,
    egresosTotal,
    saldoPeriodo,
  } = useMemo(() => {

    const ingresos =
      movsFiltrados
        .filter(
          (m) =>
            String(m.tipo).toLowerCase() === "ingreso" &&
            !m.anulado
        )
        .reduce(
          (a, b) =>
            a + Number(b.monto || 0),
          0
        );


    const egresos =
      movsFiltrados
        .filter(
          (m) =>
            String(m.tipo).toLowerCase() === "egreso" &&
            !m.anulado
        )
        .reduce(
          (a, b) =>
            a + Number(b.monto || 0),
          0
        );


    return {
      ingresosTotal: ingresos,
      egresosTotal: egresos,
      saldoPeriodo:
        ingresos - egresos,
    };

  }, [
    movsFiltrados,
  ]);

  const nombreEntidadDeMovimiento = (m) => {

    const tipo =
      String(m?.tipo || "")
        .trim()
        .toLowerCase();


    // ============================================================
    // INGRESO → CLIENTE
    // ============================================================

    if (tipo === "ingreso") {

      /*
       * Primero intentamos utilizar el cliente relacionado
       * enviado directamente por el backend.
       */

      const clienteEmbebido =
        m?.cliente ||
        m?.Cliente ||
        null;


      if (clienteEmbebido) {

        return (
          clienteEmbebido.razonsocial ||
          clienteEmbebido.razon_social ||
          clienteEmbebido.nombre ||
          clienteEmbebido.descripcion ||
          ""
        );
      }


      /*
       * Si el backend solamente devuelve cliente_id,
       * buscamos el cliente en DataContext.
       */

      const clienteId =
        m?.cliente_id ??
        m?.clienteId ??
        null;


      if (clienteId) {

        const cliente =
          clienteById.get(
            Number(clienteId)
          );


        if (cliente) {

          return (
            cliente.razonsocial ||
            cliente.razon_social ||
            cliente.nombre ||
            cliente.descripcion ||
            `Cliente #${cliente.id}`
          );
        }


        /*
         * Esto además nos permite detectar que el movimiento
         * tiene cliente_id pero el catálogo todavía no lo contiene.
         */

        return `Cliente #${clienteId}`;
      }


      return "";
    }


    // ============================================================
    // EGRESO → PROVEEDOR
    // ============================================================

    const ordenId =
      m?.ordenpago_id ||
      m?.ordenpago?.id;


    const orden =
      (
        ordenId &&
        ordenesCache[ordenId]
      ) ||
      m?.ordenpago ||
      null;


    /*
     * Primero proveedor de la OP.
     */

    const proveedorEmbebido =
      orden?.proveedor?.razonsocial ||
      orden?.proveedor?.nombre ||
      orden?.proveedor?.descripcion ||
      m?.proveedor?.razonsocial ||
      m?.proveedor?.nombre ||
      m?.proveedor?.descripcion ||
      null;


    if (proveedorEmbebido) {
      return proveedorEmbebido;
    }


    /*
     * Después proveedor_id.
     */

    const proveedorId =
      orden?.proveedor_id ??
      m?.proveedor_id ??
      null;


    if (proveedorId) {

      const proveedor =
        proveedoresTabla.find(
          (p) =>
            Number(p.id) ===
            Number(proveedorId)
        );


      if (proveedor) {

        return (
          proveedor.razonsocial ||
          proveedor.nombre ||
          proveedor.descripcion ||
          `Proveedor #${proveedor.id}`
        );
      }


      return `Proveedor #${proveedorId}`;
    }


    return "";
  };


  const cambiarOrden = (campo) => {

    setOrdenTabla((prev) => {

      if (prev.campo === campo) {
        return {
          campo,
          direccion:
            prev.direccion === "asc"
              ? "desc"
              : "asc",
        };
      }

      return {
        campo,
        direccion: "asc",
      };
    });
  };


  const indicadorOrden = (campo) => {

    if (ordenTabla.campo !== campo) {
      return "";
    }

    return ordenTabla.direccion === "asc"
      ? " ▲"
      : " ▼";
  };


  const movsOrdenados = useMemo(() => {

    const lista =
      [...movsFiltrados];


    const obtenerValor = (m) => {

      switch (ordenTabla.campo) {

        case "id":
          return Number(m.id || 0);

        case "fecha":
          return String(m.fecha || "");

        case "descripcion":
          return String(
            m.descripcion || ""
          );

        case "proyecto":
          return String(
            nombreProyecto(m) || ""
          );

        case "categoria":
          return String(
            nombreCategoria(m) || ""
          );

        case "proveedor":
          return String(
            nombreEntidadDeMovimiento(m) || ""
          );

        case "ingreso":
          return String(m.tipo).toLowerCase() === "ingreso"
            ? Number(m.monto || 0)
            : 0;

        case "egreso":
          return String(m.tipo).toLowerCase() === "egreso"
            ? Number(m.monto || 0)
            : 0;

        default:
          return "";
      }
    };


    lista.sort((a, b) => {

      const valorA =
        obtenerValor(a);

      const valorB =
        obtenerValor(b);

      let resultado = 0;


      if (
        typeof valorA === "number" &&
        typeof valorB === "number"
      ) {

        resultado =
          valorA - valorB;

      } else {

        resultado =
          String(valorA).localeCompare(
            String(valorB),
            "es",
            {
              numeric: true,
              sensitivity: "base",
            }
          );
      }


      if (resultado === 0) {
        resultado =
          Number(a.id || 0) -
          Number(b.id || 0);
      }


      return ordenTabla.direccion === "asc"
        ? resultado
        : -resultado;

    });


    return lista;

  }, [
    movsFiltrados,
    ordenTabla,
    ordenesCache,
    proveedoresTabla,
    clienteById,
    categorias,
    proyectosTabla,
    catIngresoById,
    imputacionById,
  ]);

  const exportarExcel = () => {

    if (!movsOrdenados.length) {
      return;
    }

    const datos = movsOrdenados.map((m) => {

      const esIngreso =
        String(m.tipo || "").toLowerCase() === "ingreso";

      return {
        "N°": m.id,
        "Fecha": formatFechaAR(m.fecha),
        "Descripción": m.descripcion || "",
        "Proyecto": nombreProyecto(m),
        "Categoría": nombreCategoria(m),
        "Entidad": nombreEntidadDeMovimiento(m),
        "Ingreso": esIngreso ? Number(m.monto || 0) : 0,
        "Egreso": !esIngreso ? Number(m.monto || 0) : 0,
      };
    });

    // Agregar totales al final de la planilla.

    datos.push(
      {
        "N°": "",
        "Fecha": "",
        "Descripción": "",
        "Proyecto": "",
        "Categoría": "",
        "Entidad": "",
        "Ingreso": "",
        "Egreso": "",
      },
      {
        "N°": "",
        "Fecha": "",
        "Descripción": "TOTALES DEL PERÍODO",
        "Proyecto": "",
        "Categoría": "",
        "Entidad": "",
        "Ingreso": ingresosTotal,
        "Egreso": egresosTotal,
      },
      {
        "N°": "",
        "Fecha": "",
        "Descripción": "SALDO DEL PERÍODO",
        "Proyecto": "",
        "Categoría": "",
        "Entidad": "",
        "Ingreso": saldoPeriodo,
        "Egreso": "",
      }
    );

    const hoja = XLSX.utils.json_to_sheet(datos);

    // Ancho de las columnas.

    hoja["!cols"] = [
      { wch: 10 },
      { wch: 14 },
      { wch: 50 },
      { wch: 25 },
      { wch: 35 },
      { wch: 40 },
      { wch: 20 },
      { wch: 20 },
    ];

    // Formato numérico de ingresos y egresos.

    const rango = XLSX.utils.decode_range(hoja["!ref"]);

    for (let fila = 1; fila <= rango.e.r; fila++) {

      ["G", "H"].forEach((columna) => {

        const celda = hoja[`${columna}${fila + 1}`];

        if (celda && celda.t === "n") {
          celda.z = '"$" #,##0.00';
        }

      });
    }

    // Filtros automáticos sobre los movimientos.

    hoja["!autofilter"] = {
      ref: `A1:H${movsOrdenados.length + 1}`,
    };

    const libro = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      libro,
      hoja,
      "Movimientos Bancarios"
    );

    const fechaArchivo =
      new Date().toLocaleDateString("en-CA");

    XLSX.writeFile(
      libro,
      `Movimientos_Bancarios_${fechaArchivo}.xlsx`
    );
  };

  // const puedeEditarMovimiento = (mov) => {
  //   if (!mov) return false;

  //   return (
  //     mov.referencia_id == null &&
  //     mov.referencia_tipo == null &&
  //     mov.ordenpago_id == null &&
  //     mov.comprobanteegreso_id == null &&
  //     mov.comprobanteingreso_id == null
  //   );
  // };

  const esPagoProgramadoBanco = (mov) => {
    return (
      !!mov?.id &&
      !mov.anulado &&
      mov.tipo === "egreso" &&
      mov.referencia_id != null &&
      String(mov.referencia_tipo || "")
        .trim()
        .toLowerCase() === "pagoprogramadotesoreria"
    );
  };

  // ============================================================
  // IDENTIFICAR ACREDITACIÓN BANCARIA DE ECHEQ EMITIDO
  // ============================================================

  const esAcreditacionEcheqBanco = (mov) => {

    return (
      !!mov?.id &&
      !mov.anulado &&
      String(mov.tipo || "")
        .trim()
        .toLowerCase() === "egreso" &&
      mov.referencia_id != null &&
      mov.comprobanteingreso_id == null &&
      String(mov.referencia_tipo || "")
        .trim()
        .toLowerCase() === "echeqemitido"
    );
  };

  // ============================================================
  // MOVIMIENTOS QUE SOLAMENTE PERMITEN EDITAR LA FECHA
  // ============================================================

  const soloPermiteEditarFecha = (mov) => {

    return (
      esPagoProgramadoBanco(mov) ||
      esAcreditacionEcheqBanco(mov)
    );
  };

  const esEgresoBancoOrdenPropia = (mov) => {

    return (
      !!mov?.id &&
      !mov.anulado &&
      mov.tipo === "egreso" &&
      mov.ordenpago_id != null &&
      mov.referencia_id != null &&
      mov.comprobanteegreso_id == null &&
      mov.comprobanteingreso_id == null &&
      String(mov.referencia_tipo || "")
        .trim()
        .toLowerCase() === "ordenpago" &&
      Number(mov.referencia_id) === Number(mov.ordenpago_id)
    );
  };

  const puedeEditarMovimiento = (mov) => {

    if (!mov?.id || mov.anulado) {
      return false;
    }

    // Excepción: acreditaciones bancarias que
    // solamente permiten modificar la fecha.

    if (soloPermiteEditarFecha(mov)) {
      return true;
    }

    // No permitir editar movimientos asociados a comprobantes.
    if (
      mov.comprobanteegreso_id != null ||
      mov.comprobanteingreso_id != null
    ) {
      return false;
    }

    const ordenId =
      mov.ordenpago_id ??
      mov.ordenpago?.id ??
      null;

    const referenciaTipo =
      String(mov.referencia_tipo || "")
        .trim()
        .toLowerCase();

    // Mantener el control de referencia_id.
    // Excepción: referencia a la propia Orden de Pago.
    if (mov.referencia_id != null) {

      const referenciaEsOrdenPropia =
        referenciaTipo === "ordenpago" &&
        ordenId != null &&
        Number(mov.referencia_id) === Number(ordenId);

      if (!referenciaEsOrdenPropia) {
        return false;
      }
    }

    // Sin Orden de Pago: permitir edición.
    if (ordenId == null) {
      return true;
    }

    const orden =
      ordenesCache[ordenId] ||
      mov.ordenpago ||
      null;

    // Si todavía no tenemos información de la OP,
    // esperamos su verificación.
    if (!orden) {
      return false;
    }

    // Con Orden de Pago: solamente si está pendiente.
    return (
      String(orden.estado || "")
        .trim()
        .toLowerCase() === "pendiente_aplicacion" &&
      orden.comprobanteegreso_id == null &&
      Number(orden.empresa_id) === Number(mov.empresa_id)
    );
  };


  const abrirEditarMovimiento = (e, mov) => {
    e.stopPropagation();

    if (!puedeEditarMovimiento(mov)) {
      return;
    }

    setErrorEdicion(null);

    setMovEditar({
      ...mov,
      monto: String(mov.monto ?? ""),
      descripcion: mov.descripcion || "",
      observaciones: mov.observaciones || "",
      categoriaegreso_id: mov.categoriaegreso_id ?? "",
      categoriaingreso_id: mov.categoriaingreso_id ?? "",
      proyecto_id: mov.proyecto_id ?? "",
    });

    setShowEditar(true);
  };

  const guardarEdicionMovimiento = async (e) => {

    e.preventDefault();

    if (!movEditar?.id || guardandoEdicion) {
      return;
    }

    setErrorEdicion(null);

    const payload = {};

    const soloFecha =
      soloPermiteEditarFecha(movEditar);

    // ============================================================
    // 1. CAMPOS EDITABLES DE MOVIMIENTOS GENERALES
    // ============================================================

    if (!soloFecha) {

      const monto = Number(movEditar.monto);

      if (
        !Number.isFinite(monto) ||
        Math.round(monto * 100) <= 0 ||
        monto > 99999999.99
      ) {
        setErrorEdicion("Ingresá un importe válido.");
        return;
      }

      const esIngreso =
        String(movEditar.tipo || "")
          .toLowerCase() === "ingreso";

      payload.descripcion =
        movEditar.descripcion.trim();

      payload.observaciones =
        movEditar.observaciones || null;

      payload.monto = monto;

      payload.proyecto_id =
        Number(movEditar.proyecto_id) || null;

      if (esIngreso) {

        payload.categoriaingreso_id =
          Number(movEditar.categoriaingreso_id) || null;

      } else {

        payload.categoriaegreso_id =
          Number(movEditar.categoriaegreso_id) || null;
      }
    }

    // ============================================================
    // 2. EDICIÓN DE FECHA DEL MOVIMIENTO BANCARIO
    // ============================================================

    if (
      soloFecha ||
      esEgresoBancoOrdenPropia(movEditar)
    ) {

      const fechaNueva =
        String(movEditar.fecha || "").slice(0, 10);

      const fechaValida =
        /^\d{4}-\d{2}-\d{2}$/.test(fechaNueva) &&
        !Number.isNaN(
          Date.parse(`${fechaNueva}T00:00:00Z`)
        ) &&
        new Date(`${fechaNueva}T00:00:00Z`)
          .toISOString()
          .slice(0, 10) === fechaNueva;

      if (!fechaValida) {

        setErrorEdicion("Ingresá una fecha válida.");
        return;
      }

      payload.fecha = fechaNueva;
    }

    try {

      setGuardandoEdicion(true);

      const res = await fetch(
        `${apiUrl}/movimientos-banco-tesoreria/${movEditar.id}`,
        {
          method: "PUT",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const json = await res.json();

      if (!res.ok) {
        throw new Error(
          json?.error || "No se pudo actualizar el movimiento."
        );
      }

      // Actualizar la Orden de Pago en el caché.
      if (json.ordenpago?.id) {

        setOrdenesCache((prev) => ({
          ...prev,

          [json.ordenpago.id]: {
            ...prev[json.ordenpago.id],
            ...json.ordenpago,
          },
        }));
      }

      setShowEditar(false);
      setMovEditar(null);

      await loadMovs();

    } catch (err) {

      setErrorEdicion(
        err.message || "Error actualizando el movimiento."
      );

    } finally {

      setGuardandoEdicion(false);
    }
  };

  const abrirDetalle = (mov) => {
    setMovSeleccionado(mov);
    setShowDetalle(true);
  };

  const onNuevoCreated = () => {
    loadMovs();
    setShowNuevo(false);
  };

  const eliminarMovimiento = async (e, mov) => {

    e.stopPropagation();

    if (
      !mov?.id ||
      mov.anulado ||
      (
        mov.referencia_id != null &&
        !esPagoProgramadoBanco(mov) &&
        !esEgresoBancoOrdenPropia(mov) &&
        !esAcreditacionEcheqBanco(mov)
      )
    ) {
      return;
    }

    const isIngreso =
      String(mov.tipo).toLowerCase() === "ingreso";

    const msg = esAcreditacionEcheqBanco(mov)

      ? `¿Revertir la acreditación bancaria del eCheq #${mov.referencia_id} por ${fmtMoney(mov.monto)}?

El movimiento bancario #${mov.id} será eliminado.
El eCheq volverá a estado emitido.
Se conservarán las órdenes de pago, comprobantes, abonos y aplicaciones a cuenta corriente.
El saldo bancario será actualizado.
Podrás volver a acreditar el eCheq posteriormente.`

      : esPagoProgramadoBanco(mov)

        ? `¿Revertir la acreditación del Pago Programado #${mov.referencia_id} por ${fmtMoney(mov.monto)}?

El movimiento bancario será eliminado.
El pago programado volverá a estado pendiente.
Se recalcularán los comprobantes afectados.
Se conservarán las aplicaciones a cuenta corriente.`

        : esEgresoBancoOrdenPropia(mov)

          ? `¿Eliminar el EGRESO #${mov.id} (${mov.fecha}) por ${fmtMoney(mov.monto)}?

El movimiento bancario y su Orden de Pago #${mov.ordenpago_id} serán eliminados si no tienen otras vinculaciones.
El saldo bancario será actualizado.`

          : isIngreso

            ? `¿Eliminar el INGRESO #${mov.id} (${mov.fecha}) por ${fmtMoney(mov.monto)}?`

            : `¿Eliminar el EGRESO #${mov.id} (${mov.fecha}) por ${fmtMoney(mov.monto)}?`;

    if (!window.confirm(msg)) return;

    try {

      setDeleteError(null);
      setDeletingId(mov.id);

      const res = await fetch(
        `${apiUrl}/movimientos-banco-tesoreria/${mov.id}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const json = await res.json();

      if (!res.ok) {
        throw new Error(
          json?.error ||
          "No se pudo eliminar el movimiento"
        );
      }

      await loadMovs();

    } catch (err) {

      setDeleteError(
        err.message ||
        "Error eliminando el movimiento"
      );

    } finally {

      setDeletingId(null);

    }
  };


  return (
    <Container>
      <h1 className="my-list-title dark-text">Movimientos Bancarios</h1>

      {deleteError && (
        <Alert variant="danger" className="py-2">
          {deleteError}
        </Alert>
      )}

      <div className="mb-3">

        <Button
          className="mx-2"
          variant="success"
          onClick={() => setShowNuevo(true)}
        >
          Nuevo Egreso
        </Button>

        <Button
          className="mx-2"
          variant="success"
          onClick={() => setShowNuevoIngreso(true)}
        >
          Nuevo Ingreso
        </Button>

        <Button
          className="mx-2"
          variant="outline-success"
          onClick={exportarExcel}
          disabled={loading || !movsOrdenados.length}
        >
          Exportar a Excel
        </Button>

      </div>

      {/* Filtros */}
      <Form className="mb-3">
        <Row className="g-2">


          <Col md={3}>
            <Form.Label>
              Proveedor
            </Form.Label>

            <Form.Select
              value={proveedorFiltro}
              onChange={
                (e) =>
                  setProveedorFiltro(
                    e.target.value
                  )
              }
              className="form-control my-input"
            >

              <option value="">
                Todos
              </option>

              {proveedoresTabla
                .slice()
                .sort(
                  (a, b) =>
                    String(
                      a.razonsocial ||
                      a.nombre ||
                      ""
                    ).localeCompare(
                      String(
                        b.razonsocial ||
                        b.nombre ||
                        ""
                      ),
                      "es"
                    )
                )
                .map(
                  (p) => (

                    <option
                      key={p.id}
                      value={p.id}
                    >
                      {
                        p.razonsocial ||
                        p.nombre ||
                        `Proveedor #${p.id}`
                      }
                    </option>

                  )
                )}

            </Form.Select>
          </Col>

          <Col md={3}>
            <Form.Label>
              Fecha desde
            </Form.Label>

            <Form.Control
              type="date"
              value={fechaDesde}
              onChange={
                (e) =>
                  setFechaDesde(e.target.value)
              }
            />
          </Col>


          <Col md={3}>
            <Form.Label>
              Fecha hasta
            </Form.Label>

            <Form.Control
              type="date"
              value={fechaHasta}
              onChange={
                (e) =>
                  setFechaHasta(e.target.value)
              }
            />
          </Col>


          <Col md={3}>
            <Form.Label>
              Descripción
            </Form.Label>

            <Form.Control
              placeholder="Buscar descripción…"
              value={descFiltro}
              onChange={
                (e) =>
                  setDescFiltro(e.target.value)
              }
            />
          </Col>


          <Col md={3}>
            <Form.Label>
              Categoría
            </Form.Label>

            <Form.Select
              value={catFiltro}
              onChange={
                (e) =>
                  setCatFiltro(e.target.value)
              }
              className="form-control my-input"
            >

              <option value="">
                Todas
              </option>

              {categorias
                .slice()
                .sort(
                  (a, b) =>
                    String(
                      a.nombre ||
                      a.descripcion ||
                      ""
                    ).localeCompare(
                      String(
                        b.nombre ||
                        b.descripcion ||
                        ""
                      ),
                      "es"
                    )
                )
                .map(
                  (c) => (

                    <option
                      key={c.id}
                      value={c.id}
                    >
                      {
                        c.nombre ||
                        c.descripcion ||
                        `Categoría #${c.id}`
                      }
                    </option>

                  )
                )}

            </Form.Select>
          </Col>




          <Col md={3}>
            <Form.Label>
              Banco
            </Form.Label>

            <Form.Select
              value={bancoIdFiltro}
              onChange={
                (e) =>
                  setBancoIdFiltro(
                    e.target.value
                  )
              }
              className="form-control my-input"
            >

              <option value="">
                Todos
              </option>

              {bancosParaCombo.map(
                (b) => (

                  <option
                    key={b.id}
                    value={b.id}
                  >
                    {
                      b.nombre ||
                      b.descripcion ||
                      b.alias ||
                      `Banco ${b.id}`
                    }
                  </option>

                )
              )}

            </Form.Select>
          </Col>


          <Col
            md="auto"
            className="d-flex align-items-end"
          >

            <Button
              className="mx-1"
              variant="outline-secondary"
              onClick={onAplicarFiltro}
              disabled={loading}
            >
              {
                loading
                  ? (
                    <Spinner
                      animation="border"
                      size="sm"
                    />
                  )
                  : "Aplicar filtro"
              }
            </Button>

            <Button
              className="mx-1"
              variant="outline-dark"
              onClick={onLimpiarFiltro}
              disabled={loading}
            >
              Limpiar
            </Button>

          </Col>

        </Row>
      </Form>

      <Table striped bordered hover>
        <thead>
          <tr>

            <th
              onClick={() => cambiarOrden("id")}
              style={{ cursor: "pointer", userSelect: "none" }}
              title="Ordenar por número"
            >
              #{indicadorOrden("id")}
            </th>

            <th
              onClick={() => cambiarOrden("fecha")}
              style={{ cursor: "pointer", userSelect: "none" }}
              title="Ordenar por fecha"
            >
              Fecha{indicadorOrden("fecha")}
            </th>

            <th
              onClick={() => cambiarOrden("descripcion")}
              style={{ cursor: "pointer", userSelect: "none" }}
              title="Ordenar por descripción"
            >
              Descripción{indicadorOrden("descripcion")}
            </th>

            <th
              onClick={() => cambiarOrden("proyecto")}
              style={{ cursor: "pointer", userSelect: "none" }}
              title="Ordenar por proyecto"
            >
              Proyecto{indicadorOrden("proyecto")}
            </th>

            <th
              onClick={() => cambiarOrden("categoria")}
              style={{ cursor: "pointer", userSelect: "none" }}
              title="Ordenar por categoría"
            >
              Categoría{indicadorOrden("categoria")}
            </th>

            <th
              onClick={() => cambiarOrden("proveedor")}
              style={{ cursor: "pointer", userSelect: "none" }}
              title="Ordenar por proveedor"
            >
              Entidad{indicadorOrden("proveedor")}
            </th>

            <th
              className="text-end"
              onClick={() => cambiarOrden("ingreso")}
              style={{ cursor: "pointer", userSelect: "none" }}
              title="Ordenar por ingreso"
            >
              Ingreso{indicadorOrden("ingreso")}
            </th>

            <th
              className="text-end"
              onClick={() => cambiarOrden("egreso")}
              style={{ cursor: "pointer", userSelect: "none" }}
              title="Ordenar por egreso"
            >
              Egreso{indicadorOrden("egreso")}
            </th>

            <th>
              Acciones
            </th>

          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={9} className="text-center text-muted">
                Cargando movimientos...
              </td>
            </tr>
          )}

          {!loading &&
            movsOrdenados.map((m) => {
              const isIngreso = String(m.tipo).toLowerCase() === "ingreso";
              return (
                <tr
                  key={m.id}
                  onDoubleClick={() => abrirDetalle(m)}
                  style={{ cursor: "pointer" }}
                  title="Doble click para ver detalle de la Orden de Pago"
                  onClick={() => setMovSeleccionado(m)}
                >
                  <td>{m.id}</td>
                  <td>{formatFechaAR(m.fecha)}</td>
                  <td>{m.descripcion || ""}</td>
                  <td>{nombreProyecto(m)}</td>
                  <td>{nombreCategoria(m)}</td>
                  <td>{nombreEntidadDeMovimiento(m)}</td>
                  <td className="text-end">{isIngreso ? fmtMoney(m.monto) : ""}</td>
                  <td className="text-end">{!isIngreso ? fmtMoney(m.monto) : ""}</td>
                  <td className="text-nowrap">

                    {/* <Button
                      size="sm"
                      variant="outline-primary"
                      className="me-2"
                      onClick={(e) =>
                        abrirEditarMovimiento(e, m)
                      }
                      disabled={!puedeEditarMovimiento(m)}
                      title={
                        puedeEditarMovimiento(m)
                          ? "Editar movimiento"
                          : "No se puede editar porque el movimiento está vinculado a otra operación"
                      }
                    >
                      Editar
                    </Button> */}

                    <Button
                      size="sm"
                      variant="outline-primary"
                      className="me-2"
                      onClick={(e) =>
                        abrirEditarMovimiento(e, m)
                      }
                      disabled={!puedeEditarMovimiento(m)}
                      title={
                        puedeEditarMovimiento(m)
                          ? "Editar movimiento bancario"
                          : "Movimiento vinculado a una operación que no permite edición"
                      }
                    >
                      Editar
                    </Button>

                    <Button
                      size="sm"
                      variant="outline-danger"
                      onClick={(e) =>
                        eliminarMovimiento(e, m)
                      }
                      disabled={
                        deletingId === m.id ||
                        m.anulado ||
                        (
                          m.referencia_id != null &&
                          !esPagoProgramadoBanco(m) &&
                          !esEgresoBancoOrdenPropia(m) &&
                          !esAcreditacionEcheqBanco(m)
                        )
                      }
                      title={
                        esAcreditacionEcheqBanco(m)
                          ? "Revertir acreditación bancaria del eCheq"
                          : esPagoProgramadoBanco(m)
                            ? "Revertir acreditación del pago programado"
                            : esEgresoBancoOrdenPropia(m)
                              ? "Eliminar egreso bancario y su orden de pago propia"
                              : m.referencia_id != null
                                ? "No se puede eliminar un movimiento vinculado"
                                : "Eliminar movimiento bancario"
                      }
                    >
                      {deletingId === m.id ? (
                        <Spinner
                          size="sm"
                          animation="border"
                        />
                      ) : (
                        "Eliminar"
                      )}
                    </Button>

                  </td>
                </tr>
              );
            })}

          {!loading && movsFiltrados.length === 0 && (
            <tr>
              <td colSpan={9} className="text-center text-muted">
                No hay movimientos para mostrar.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={7} className="text-end">
              <strong>Totales del período</strong>
            </td>
            <td className="text-end">
              <strong>{fmtMoney(ingresosTotal)}</strong>
            </td>
            <td className="text-end">
              <strong>{fmtMoney(egresosTotal)}</strong>
            </td>
          </tr>
          <tr>
            <td colSpan={7} className="text-end">
              <strong>Saldo (Ingresos − Egresos)</strong>
            </td>
            <td colSpan={2} className="text-end">
              <strong>{fmtMoney(saldoPeriodo)}</strong>
            </td>
          </tr>
        </tfoot>
      </Table>

      {/* Modal: Nuevo Movimiento (Banco) */}
      <NuevoMovimientoBanco
        show={showNuevo}
        onHide={() => setShowNuevo(false)}
        onCreated={onNuevoCreated}
      />

      {/* Modal: Detalle de OP */}
      <OrdenPagoDetalleModal
        show={showDetalle}
        onHide={() => setShowDetalle(false)}
        movimiento={movSeleccionado}
        ordenId={movSeleccionado?.ordenpago_id || movSeleccionado?.ordenpago?.id}
        orden={(() => {
          const oid = movSeleccionado?.ordenpago_id || movSeleccionado?.ordenpago?.id;
          return oid ? ordenesCache[oid] : null;
        })()}
      />

      {showNuevoIngreso && (
        <NuevoMovimientoBancoIngreso
          show={true}
          onHide={() => {
            setShowNuevoIngreso(false);
          }}
          onCreated={() => {
            loadMovs();
            setShowNuevoIngreso(false);
          }}
        />
      )}

      {/* Modal: Editar movimiento bancario */}

      {showEditar && movEditar && (

        <Modal
          show={showEditar}
          onHide={() => {
            if (!guardandoEdicion) {
              setShowEditar(false);
              setMovEditar(null);
            }
          }}
          size="lg"
          centered
          backdrop={guardandoEdicion ? "static" : true}
          keyboard={!guardandoEdicion}
        >

          <Form onSubmit={guardarEdicionMovimiento}>

            <Modal.Header closeButton={!guardandoEdicion}>

              <Modal.Title>
                Editar movimiento bancario #{movEditar.id}
              </Modal.Title>

            </Modal.Header>

            <Modal.Body>

              {errorEdicion && (
                <Alert variant="danger">
                  {errorEdicion}
                </Alert>
              )}

              <Row className="mb-3">

                <Col md={4}>

                  <Form.Label>Tipo</Form.Label>

                  <Form.Control
                    value={
                      movEditar.tipo === "ingreso"
                        ? "Ingreso"
                        : "Egreso"
                    }
                    disabled
                  />

                </Col>

                <Col md={4}>

                  <Form.Label>Fecha</Form.Label>

                  <Form.Control
                    type="date"
                    value={String(movEditar.fecha || "").slice(0, 10)}
                    disabled={
                      guardandoEdicion ||
                      (
                        !soloPermiteEditarFecha(movEditar) &&
                        !esEgresoBancoOrdenPropia(movEditar)
                      )
                    }
                    onChange={(e) =>
                      setMovEditar((prev) => ({
                        ...prev,
                        fecha: e.target.value,
                      }))
                    }
                    required
                  />

                </Col>

                <Col md={4}>

                  <Form.Label>Orden de Pago</Form.Label>

                  <Form.Control
                    value={movEditar.ordenpago_id || "Sin OP"}
                    disabled
                  />

                </Col>

              </Row>

              <Row className="mb-3">

                <Col md={8}>

                  <Form.Label>Descripción</Form.Label>

                  <Form.Control
                    value={movEditar.descripcion}
                    disabled={
                      guardandoEdicion ||
                      soloPermiteEditarFecha(movEditar)
                    }
                    onChange={(e) =>
                      setMovEditar((prev) => ({
                        ...prev,
                        descripcion: e.target.value,
                      }))
                    }
                    required
                  />

                </Col>

                <Col md={4}>

                  <Form.Label>Importe</Form.Label>

                  <Form.Control
                    type="number"
                    min="0.01"
                    step="0.01"
                    max="99999999.99"
                    value={movEditar.monto}
                    disabled={
                      guardandoEdicion ||
                      soloPermiteEditarFecha(movEditar)
                    }
                    onChange={(e) =>
                      setMovEditar((prev) => ({
                        ...prev,
                        monto: e.target.value,
                      }))
                    }
                    required
                  />

                </Col>

              </Row>

              <Row className="mb-3">

                <Col md={6}>

                  <Form.Label>Categoría</Form.Label>

                  {movEditar.tipo === "ingreso" ? (

                    <Form.Select
                      value={movEditar.categoriaingreso_id}
                      disabled={
                        guardandoEdicion ||
                        soloPermiteEditarFecha(movEditar)
                      }
                      onChange={(e) =>
                        setMovEditar((prev) => ({
                          ...prev,
                          categoriaingreso_id: e.target.value,
                        }))
                      }
                    >

                      <option value="">
                        Sin categoría
                      </option>

                      {categoriasIngreso.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre || c.descripcion || `#${c.id}`}
                        </option>
                      ))}

                    </Form.Select>

                  ) : (

                    <Form.Select
                      value={movEditar.categoriaegreso_id}
                      disabled={
                        guardandoEdicion ||
                        soloPermiteEditarFecha(movEditar)
                      }
                      onChange={(e) =>
                        setMovEditar((prev) => ({
                          ...prev,
                          categoriaegreso_id: e.target.value,
                        }))
                      }
                    >

                      <option value="">
                        Sin categoría
                      </option>

                      {categorias.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre || c.descripcion || `#${c.id}`}
                        </option>
                      ))}

                    </Form.Select>

                  )}

                </Col>

                <Col md={6}>

                  <Form.Label>Proyecto</Form.Label>

                  <Form.Select
                    value={movEditar.proyecto_id}
                    disabled={
                      guardandoEdicion ||
                      soloPermiteEditarFecha(movEditar)
                    }
                    onChange={(e) =>
                      setMovEditar((prev) => ({
                        ...prev,
                        proyecto_id: e.target.value,
                      }))
                    }
                  >

                    <option value="">
                      Sin proyecto
                    </option>

                    {proyectosTabla.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.descripcion || `#${p.id}`}
                      </option>
                    ))}

                  </Form.Select>

                </Col>

              </Row>

              <Form.Group className="mb-3">

                <Form.Label>Observaciones</Form.Label>

                <Form.Control
                  as="textarea"
                  rows={3}
                  value={movEditar.observaciones}
                  disabled={
                    guardandoEdicion ||
                    soloPermiteEditarFecha(movEditar)
                  }
                  onChange={(e) =>
                    setMovEditar((prev) => ({
                      ...prev,
                      observaciones: e.target.value,
                    }))
                  }
                />

              </Form.Group>

              {esAcreditacionEcheqBanco(movEditar) ? (

                <Alert variant="info" className="mb-0">
                  Este movimiento corresponde a la acreditación
                  bancaria del eCheq #{movEditar.referencia_id}.
                  Solamente se permite modificar la fecha del
                  débito bancario. No se modificarán el importe,
                  el eCheq, las órdenes de pago, los comprobantes
                  ni las aplicaciones a cuenta corriente.
                </Alert>

              ) : esPagoProgramadoBanco(movEditar) ? (

                <Alert variant="info" className="mb-0">
                  Este movimiento corresponde a un pago
                  programado acreditado. Solamente se permite
                  modificar la fecha de acreditación.
                </Alert>

              ) : movEditar.ordenpago_id ? (

                <Alert variant="info" className="mb-0">
                  Si se modifica el importe del movimiento,
                  también se actualizará el total de la Orden
                  de Pago asociada.
                </Alert>

              ) : null}

            </Modal.Body>

            <Modal.Footer>

              <Button
                variant="secondary"
                disabled={guardandoEdicion}
                onClick={() => {
                  setShowEditar(false);
                  setMovEditar(null);
                }}
              >
                Cancelar
              </Button>

              <Button
                variant="primary"
                type="submit"
                disabled={guardandoEdicion}
              >

                {guardandoEdicion
                  ? "Guardando..."
                  : "Guardar cambios"}

              </Button>

            </Modal.Footer>

          </Form>

        </Modal>

      )}

    </Container>
  );
}
