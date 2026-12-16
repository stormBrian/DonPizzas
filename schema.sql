-- ============================================================
-- DON PIZZAS · Esquema de la base de datos (Etapa 4)
-- ------------------------------------------------------------
-- Cómo usarlo en pgAdmin 4:
--   1. Clic derecho sobre la base de datos "donpizzas" > Query Tool.
--   2. Pega todo este archivo y pulsa F5 (Execute).
--
-- Es SQL estándar de PostgreSQL (versión 12 o mayor), sin comandos
-- de psql. Se puede ejecutar varias veces: no borra datos ni
-- duplica los datos iniciales.
-- ============================================================

-- ---------- Configuración general ----------
-- Una fila por sección: negocio, horarios, delivery, pagos y
-- tamano_inicial. El valor se guarda como JSONB.
CREATE TABLE IF NOT EXISTS configuracion (
  clave          TEXT PRIMARY KEY,
  valor          JSONB NOT NULL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Tamaños de pizza ----------
CREATE TABLE IF NOT EXISTS tamanos (
  id           TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
  nombre       TEXT NOT NULL,
  tajadas      INTEGER NOT NULL CHECK (tajadas BETWEEN 2 AND 16),
  diametro_cm  NUMERIC(5,1) NOT NULL CHECK (diametro_cm BETWEEN 10 AND 80),
  precio_base  NUMERIC(10,2) NOT NULL CHECK (precio_base >= 0),
  ideal        TEXT NOT NULL DEFAULT '',
  activo       BOOLEAN NOT NULL DEFAULT TRUE,
  orden        INTEGER NOT NULL DEFAULT 0
);

-- ---------- Ingredientes ----------
CREATE TABLE IF NOT EXISTS ingredientes (
  id             TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
  nombre         TEXT NOT NULL,
  precio_tajada  NUMERIC(10,2) NOT NULL CHECK (precio_tajada >= 0),
  activo         BOOLEAN NOT NULL DEFAULT TRUE,
  orden          INTEGER NOT NULL DEFAULT 0
);

-- ---------- Sabores clásicos ----------
-- "ingredientes" es la lista de ids de la tabla ingredientes.
CREATE TABLE IF NOT EXISTS sabores_clasicos (
  id            TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
  nombre        TEXT NOT NULL,
  descripcion   TEXT NOT NULL DEFAULT '',
  ingredientes  TEXT[] NOT NULL DEFAULT '{}',
  activo        BOOLEAN NOT NULL DEFAULT TRUE,
  orden         INTEGER NOT NULL DEFAULT 0
);

-- ---------- Extras y bebidas ----------
CREATE TABLE IF NOT EXISTS extras (
  id         TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
  categoria  TEXT NOT NULL,
  nombre     TEXT NOT NULL,
  precio     NUMERIC(10,2) NOT NULL CHECK (precio >= 0),
  activo     BOOLEAN NOT NULL DEFAULT TRUE,
  orden      INTEGER NOT NULL DEFAULT 0
);

-- ---------- Pedidos ----------
-- El código legible (DP-1001, DP-1002...) sale de una secuencia
-- que empieza en 1001.
CREATE SEQUENCE IF NOT EXISTS pedidos_numero_seq START WITH 1001;

CREATE TABLE IF NOT EXISTS pedidos (
  id                BIGSERIAL PRIMARY KEY,
  numero            INTEGER NOT NULL UNIQUE DEFAULT nextval('pedidos_numero_seq'),
  codigo            TEXT GENERATED ALWAYS AS ('DP-' || numero::text) STORED UNIQUE,
  creado_en         TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),

  cliente_nombre    TEXT NOT NULL,
  cliente_telefono  TEXT NOT NULL,
  tipo_entrega      TEXT NOT NULL CHECK (tipo_entrega IN ('recojo', 'delivery')),
  direccion         TEXT,
  referencia        TEXT,

  metodo_pago       TEXT NOT NULL,           -- id del método (yape-plin, efectivo, tarjeta)
  metodo_pago_nombre TEXT NOT NULL,          -- nombre que vio el cliente
  paga_con          NUMERIC(10,2),           -- solo efectivo, si indicó con cuánto paga
  notas             TEXT,

  items             JSONB NOT NULL,          -- pizzas con el detalle de cada tajada
  extras            JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal_pizzas   NUMERIC(10,2) NOT NULL,
  subtotal_extras   NUMERIC(10,2) NOT NULL DEFAULT 0,
  costo_delivery    NUMERIC(10,2) NOT NULL DEFAULT 0,
  total             NUMERIC(10,2) NOT NULL CHECK (total >= 0),

  estado            TEXT NOT NULL DEFAULT 'recibido'
                    CHECK (estado IN ('recibido', 'preparando', 'en_camino', 'entregado', 'cancelado')),
  mensaje           TEXT                     -- texto que se envió por WhatsApp
);

CREATE INDEX IF NOT EXISTS pedidos_estado_idx    ON pedidos (estado);
CREATE INDEX IF NOT EXISTS pedidos_creado_en_idx ON pedidos (creado_en DESC);

-- ============================================================
-- DATOS INICIALES (los mismos de data.js)
-- ON CONFLICT DO NOTHING: si ya existen, no se tocan, así que
-- los cambios que hagas desde el panel no se pierden al volver
-- a ejecutar este archivo.
-- ============================================================

INSERT INTO configuracion (clave, valor) VALUES
  ('negocio', '{
     "nombre": "Don Pizzas",
     "whatsapp": "51999999999",
     "moneda": "S/",
     "zonaHoraria": "America/Lima",
     "baseIncluye": "salsa de tomate y queso mozzarella",
     "aceptaPedidosCerrado": true
   }'::jsonb),
  ('horarios', '[
     {"dia": "Domingo",   "turnos": [{"abre": "16:00", "cierra": "22:30"}]},
     {"dia": "Lunes",     "turnos": []},
     {"dia": "Martes",    "turnos": [{"abre": "17:00", "cierra": "23:00"}]},
     {"dia": "Miércoles", "turnos": [{"abre": "17:00", "cierra": "23:00"}]},
     {"dia": "Jueves",    "turnos": [{"abre": "17:00", "cierra": "23:00"}]},
     {"dia": "Viernes",   "turnos": [{"abre": "17:00", "cierra": "00:30"}]},
     {"dia": "Sábado",    "turnos": [{"abre": "17:00", "cierra": "00:30"}]}
   ]'::jsonb),
  ('delivery', '{"costo": 4.00, "nota": "Delivery en distritos cercanos al local."}'::jsonb),
  ('pagos', '[
     {"id": "yape-plin", "nombre": "Yape / Plin", "numero": "999 999 999", "titular": "Don Pizzas",
      "detalle": "Yapea o plinea al {numero} a nombre de {titular}. Después de enviar el pedido por WhatsApp, manda también la captura del pago."},
     {"id": "efectivo", "nombre": "Efectivo", "pideVuelto": true,
      "detalle": "Si quieres, indica con cuánto pagas y calculamos tu vuelto."},
     {"id": "tarjeta", "nombre": "Tarjeta (POS)",
      "detalle": "Pagas con tarjeta en el POS al recibir o recoger tu pedido."}
   ]'::jsonb),
  ('tamano_inicial', '"mediana"'::jsonb)
ON CONFLICT (clave) DO NOTHING;

INSERT INTO tamanos (id, nombre, tajadas, diametro_cm, precio_base, ideal, activo, orden) VALUES
  ('personal', 'Personal', 4, 22, 18.00, '1 persona',      TRUE, 1),
  ('mediana',  'Mediana',  6, 30, 30.00, '2 personas',     TRUE, 2),
  ('familiar', 'Familiar', 8, 36, 42.00, '3 o 4 personas', TRUE, 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO ingredientes (id, nombre, precio_tajada, activo, orden) VALUES
  ('pepperoni',   'Pepperoni',   1.20, TRUE, 1),
  ('jamon',       'Jamón',       0.90, TRUE, 2),
  ('champinones', 'Champiñones', 0.80, TRUE, 3),
  ('aceitunas',   'Aceitunas',   0.60, TRUE, 4),
  ('pimiento',    'Pimiento',    0.60, TRUE, 5),
  ('pina',        'Piña',        0.70, TRUE, 6),
  ('tocino',      'Tocino',      1.20, TRUE, 7),
  ('cebolla',     'Cebolla',     0.40, TRUE, 8),
  ('extra-queso', 'Extra queso', 1.00, TRUE, 9)
ON CONFLICT (id) DO NOTHING;

INSERT INTO sabores_clasicos (id, nombre, descripcion, ingredientes, activo, orden) VALUES
  ('americana',   'Americana',   'Jamón, pepperoni y champiñones',            ARRAY['jamon', 'pepperoni', 'champinones'],               TRUE, 1),
  ('hawaiana',    'Hawaiana',    'Jamón y piña',                              ARRAY['jamon', 'pina'],                                   TRUE, 2),
  ('pepperoni',   'Pepperoni',   'Pepperoni',                                 ARRAY['pepperoni'],                                       TRUE, 3),
  ('vegetariana', 'Vegetariana', 'Champiñones, aceitunas, pimiento y cebolla', ARRAY['champinones', 'aceitunas', 'pimiento', 'cebolla'], TRUE, 4),
  ('carnivora',   'Carnívora',   'Pepperoni, jamón y tocino',                 ARRAY['pepperoni', 'jamon', 'tocino'],                    TRUE, 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO extras (id, categoria, nombre, precio, activo, orden) VALUES
  ('pan-ajo',       'Acompañamientos', 'Pan al ajo',           9.00,  TRUE, 1),
  ('pan-ajo-queso', 'Acompañamientos', 'Pan al ajo con queso', 12.00, TRUE, 2),
  ('gaseosa-500',   'Bebidas',         'Gaseosa 500 ml',       4.00,  TRUE, 3),
  ('gaseosa-15',    'Bebidas',         'Gaseosa 1.5 L',        9.00,  TRUE, 4),
  ('agua-625',      'Bebidas',         'Agua mineral 625 ml',  3.00,  TRUE, 5),
  ('salsa-ajo',     'Salsas',          'Salsa de ajo',         2.00,  TRUE, 6),
  ('salsa-aji',     'Salsas',          'Salsa de ají',         2.00,  TRUE, 7),
  ('salsa-bbq',     'Salsas',          'Salsa BBQ',            2.50,  TRUE, 8)
ON CONFLICT (id) DO NOTHING;
