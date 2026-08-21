-- =========================================================
-- ReservaFácil — seed.sql (OPCIONAL, apenas para DESENVOLVIMENTO)
-- Não execute isso em produção. Ele só insere dados quando as
-- tabelas ainda estão vazias, para não duplicar nada.
-- Reservas e professores não são "seedados": eles nascem do uso
-- real do sistema (cadastro de professor pelo admin, login real).
-- =========================================================

insert into rooms (name, code, building, floor, capacity, type)
select * from (values
  ('Sala 01', '01', 'Bloco A', '1º andar', 35, 'Sala de aula'),
  ('Sala 02', '02', 'Bloco A', '1º andar', 35, 'Sala de aula'),
  ('Sala 03', '03', 'Bloco A', '1º andar', 40, 'Sala de aula'),
  ('Laboratório de Informática', 'LAB', 'Bloco E', 'Térreo', 30, 'Laboratório')
) as v(name, code, building, floor, capacity, type)
where not exists (select 1 from rooms);

insert into time_slots (name, start_time, end_time, order_index)
select * from (values
  ('1º horário', time '07:10', time '08:00', 1),
  ('2º horário', time '08:00', time '08:50', 2),
  ('3º horário', time '08:50', time '09:40', 3),
  ('Intervalo + 4º horário', time '10:00', time '10:50', 4),
  ('5º horário', time '10:50', time '11:40', 5),
  ('Período da tarde', time '13:30', time '14:30', 6),
  ('Último horário', time '14:30', time '15:30', 7)
) as v(name, start_time, end_time, order_index)
where not exists (select 1 from time_slots);
