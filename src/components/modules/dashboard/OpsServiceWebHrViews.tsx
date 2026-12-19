import React, { useMemo, useState } from 'react';
import {
  AreaLineChart,
  BarChart,
  ChartCard,
  GaugeDialChart,
  KpiCard,
  LeaderboardTable,
  PieDonutChart,
  TreemapGrid,
} from './DashboardCharts';
import {
  DashboardLiveInput,
  formatMoneyCompact,
  groupByMonth,
  isInPeriod,
} from './dashboardTypes';
import { formatNumber } from '../../../utils/format';

export const OpsServiceWebHrViews: React.FC<{
  dashboardId: string;
  ctx: DashboardLiveInput;
}> = ({ dashboardId, ctx }) => {
  const fMoney = (v: number) => formatMoneyCompact(v, ctx.compactNumbers);
  const jump = ctx.onNavigateModule;

  const [salaryGroupBy, setSalaryGroupBy] = useState<'dept' | 'job' | 'contract' | 'status'>('dept');

  const periodMoves = useMemo(
    () =>
      ctx.stockMoves.filter((m) =>
        isInPeriod(m.createdAt, ctx.period, ctx.periodOffset)
      ),
    [ctx.stockMoves, ctx.period, ctx.periodOffset]
  );

  const periodVendBills = useMemo(
    () =>
      ctx.invoices.filter(
        (i) =>
          i.type === 'vendor_bill' &&
          i.status !== 'cancelled' &&
          isInPeriod(i.invoiceDate || i.createdAt, ctx.period, ctx.periodOffset)
      ),
    [ctx.invoices, ctx.period, ctx.periodOffset]
  );

  const stockTotals = useMemo(() => {
    const qtyAvail = ctx.products.reduce((s, p) => s + (p.qtyOnHand || 0), 0);
    const qtyRes = ctx.products.reduce((s, p) => s + (p.qtyReserved || 0), 0);
    const valAvail = ctx.products.reduce(
      (s, p) => s + (p.qtyOnHand || 0) * (p.costPrice || 0),
      0
    );
    const valRes = ctx.products.reduce(
      (s, p) => s + (p.qtyReserved || 0) * (p.costPrice || 0),
      0
    );
    const negProducts = ctx.products.filter((p) => (p.qtyOnHand || 0) < 0);
    const lowProducts = ctx.products.filter(
      (p) => (p.qtyOnHand || 0) <= (p.minStock || 0)
    );
    return { qtyAvail, qtyRes, valAvail, valRes, negProducts, lowProducts };
  }, [ctx.products]);

  // ---------------- LOGISTICS ----------------
  if (dashboardId === 'log_daily') {
    const inMoves = periodMoves.filter((m) => m.moveType === 'in');
    const outMoves = periodMoves.filter((m) => m.moveType === 'out');
    const adjMoves = periodMoves.filter((m) => m.moveType === 'adjust');

    const pendingIn = inMoves.filter((m) => m.status === 'draft');
    const pendingOut = outMoves.filter((m) => m.status === 'draft');
    const pendingAdj = adjMoves.filter((m) => m.status === 'draft');

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <KpiCard title="Phiếu xuất chờ giao" value={formatNumber(pendingOut.length)} subtitle={`Tổng ${outMoves.length} phiếu xuất`} />
          <KpiCard title="Phiếu nhập chờ kiểm đếm" value={formatNumber(pendingIn.length)} subtitle={`Tổng ${inMoves.length} phiếu nhập`} />
          <KpiCard title="Điều chỉnh / Kiểm kê chờ duyệt" value={formatNumber(pendingAdj.length)} subtitle={`Tổng ${adjMoves.length} phiếu điều chỉnh`} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Số lượng hàng hóa theo Loại phiếu kho">
            <BarChart
              legend1="Hoàn thành (Done)"
              legend2="Chờ xử lý (Draft)"
              color="#74C0FC"
              color2="#FFA8A8"
              data={[
                {
                  label: 'Nhập kho',
                  value: inMoves.filter((m) => m.status === 'done').reduce((s, m) => s + m.quantity, 0),
                  value2: pendingIn.reduce((s, m) => s + m.quantity, 0),
                },
                {
                  label: 'Xuất kho',
                  value: outMoves.filter((m) => m.status === 'done').reduce((s, m) => s + m.quantity, 0),
                  value2: pendingOut.reduce((s, m) => s + m.quantity, 0),
                },
                {
                  label: 'Kiểm kê',
                  value: adjMoves.filter((m) => m.status === 'done').reduce((s, m) => s + m.quantity, 0),
                  value2: pendingAdj.reduce((s, m) => s + m.quantity, 0),
                },
              ]}
            />
          </ChartCard>
          <ChartCard title="Tỷ lệ hoàn tất phiếu kho">
            <PieDonutChart
              slices={[
                { label: 'Hoàn thành', value: periodMoves.filter((m) => m.status === 'done').length, color: '#8CE99A' },
                { label: 'Chờ xử lý', value: periodMoves.filter((m) => m.status === 'draft').length, color: '#FFE066' },
                { label: 'Đã hủy', value: periodMoves.filter((m) => m.status === 'cancelled').length, color: '#FFA8A8' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <LeaderboardTable
            title="Phiếu nhập kho (Nhấp để mở Kho)"
            barKey="qty"
            onRowClick={(r) => jump('inventory', 'moves', String(r.ref))}
            columns={[
              { key: 'ref', label: 'Mã phiếu' },
              { key: 'prod', label: 'Sản phẩm' },
              { key: 'qty', label: 'SL', align: 'right' },
            ]}
            rows={inMoves.map((m) => ({
              ref: m.reference,
              prod: m.productName,
              qty: m.quantity,
            }))}
          />
          <LeaderboardTable
            title="Phiếu kiểm kê / điều chỉnh"
            barKey="qty"
            onRowClick={(r) => jump('inventory', 'moves', String(r.ref))}
            columns={[
              { key: 'ref', label: 'Mã phiếu' },
              { key: 'wh', label: 'Kho' },
              { key: 'qty', label: 'SL', align: 'right' },
            ]}
            rows={adjMoves.map((m) => ({
              ref: m.reference,
              wh: m.warehouse,
              qty: m.quantity,
            }))}
          />
          <LeaderboardTable
            title="Phiếu xuất giao hàng (Nhấp để mở Kho)"
            barKey="qty"
            onRowClick={(r) => jump('inventory', 'moves', String(r.ref))}
            columns={[
              { key: 'ref', label: 'Mã phiếu' },
              { key: 'partner', label: 'Khách hàng' },
              { key: 'qty', label: 'SL', align: 'right' },
            ]}
            rows={outMoves.map((m) => ({
              ref: m.reference,
              partner: m.partnerName || 'Khách lẻ',
              qty: m.quantity,
            }))}
          />
        </div>
      </div>
    );
  }

  if (dashboardId === 'log_operations') {
    const doneMoves = periodMoves.filter((m) => m.status === 'done');
    const completionRate = periodMoves.length
      ? Math.round((doneMoves.length / periodMoves.length) * 100)
      : 0;
    const totalOrders = ctx.salesOrders.filter((o) => o.status === 'confirmed' || o.status === 'delivered' || o.status === 'invoiced');
    const deliveredOrders = totalOrders.filter((o) => o.deliveryStatus === 'done');
    const deliveryRate = totalOrders.length
      ? Math.round((deliveredOrders.length / totalOrders.length) * 100)
      : 0;

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Tổng phiếu dịch chuyển kho" value={formatNumber(periodMoves.length)} />
          <KpiCard title="Tỷ lệ hoàn tất phiếu kho" value={`${completionRate}%`} subtitle={`${doneMoves.length}/${periodMoves.length} phiếu`} />
          <KpiCard title="Tỷ lệ giao đơn bán hàng" value={`${deliveryRate}%`} subtitle={`${deliveredOrders.length}/${totalOrders.length} đơn đã giao`} />
          <KpiCard title="Sản phẩm dưới định mức" value={formatNumber(stockTotals.lowProducts.length)} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Số lượng phiếu theo loại thao tác">
            <PieDonutChart
              slices={[
                { label: 'Xuất kho (Out)', value: periodMoves.filter((m) => m.moveType === 'out').length, color: '#74C0FC' },
                { label: 'Nhập kho (In)', value: periodMoves.filter((m) => m.moveType === 'in').length, color: '#8CE99A' },
                { label: 'Điều chỉnh (Adjust)', value: periodMoves.filter((m) => m.moveType === 'adjust').length, color: '#B197FC' },
              ]}
            />
          </ChartCard>
          <ChartCard title="Khối lượng dịch chuyển theo kho">
            <BarChart
              stacked
              legend1="Nhập"
              legend2="Xuất"
              color="#8CE99A"
              color2="#74C0FC"
              data={Array.from(new Set(periodMoves.map((m) => m.warehouse))).map((wh) => ({
                label: wh,
                value: periodMoves
                  .filter((m) => m.warehouse === wh && m.moveType === 'in')
                  .reduce((s, m) => s + m.quantity, 0),
                value2: periodMoves
                  .filter((m) => m.warehouse === wh && m.moveType === 'out')
                  .reduce((s, m) => s + m.quantity, 0),
              }))}
            />
          </ChartCard>
        </div>
      </div>
    );
  }

  if (dashboardId === 'log_inventory') {
    const qtyPct =
      stockTotals.qtyAvail + stockTotals.qtyRes > 0
        ? Math.round((stockTotals.qtyRes / (stockTotals.qtyAvail + stockTotals.qtyRes)) * 100)
        : 0;
    const valPct =
      stockTotals.valAvail + stockTotals.valRes > 0
        ? Math.round((stockTotals.valRes / (stockTotals.valAvail + stockTotals.valRes)) * 100)
        : 0;

    const whMap = new Map<string, number>();
    ctx.products.forEach((p) => {
      whMap.set(
        p.warehouse || 'Kho mặc định',
        (whMap.get(p.warehouse || 'Kho mặc định') || 0) + (p.qtyOnHand || 0) * (p.costPrice || 0)
      );
    });

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <KpiCard title="% SL tồn kho đặt trước" value={`${qtyPct}%`} subtitle={`${formatNumber(stockTotals.qtyRes)}/${formatNumber(stockTotals.qtyAvail)} tồn`} />
          <KpiCard title="% Giá trị đặt trước" value={`${valPct}%`} subtitle={fMoney(stockTotals.valRes)} />
          <KpiCard title="Tổng giá trị tồn kho" value={fMoney(stockTotals.valAvail)} subtitle={`${stockTotals.negProducts.length} mã âm kho`} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Số lượng khả dụng & đặt trước theo sản phẩm">
            <BarChart
              stacked
              rotateLabels
              legend1="Khả dụng (On Hand)"
              legend2="Đặt trước (Reserved)"
              color="#74C0FC"
              color2="#FFA8A8"
              data={ctx.products.slice(0, 10).map((p) => ({
                label: p.name,
                value: p.qtyOnHand || 0,
                value2: p.qtyReserved || 0,
              }))}
            />
          </ChartCard>
          <ChartCard title="Giá trị hàng tồn kho theo từng Kho">
            <BarChart
              legend1="Giá trị tồn kho"
              color="#8CE99A"
              data={Array.from(whMap.entries()).map(([label, value]) => ({
                label,
                value,
              }))}
              formatVal={(v) => fMoney(v)}
            />
          </ChartCard>
        </div>
        <LeaderboardTable
          title="Danh mục tồn kho & Cảnh báo định mức (Nhấp để mở Kho hàng)"
          barKey="qty"
          onRowClick={(r) => jump('inventory', 'products', String(r.sku))}
          columns={[
            { key: 'sku', label: 'SKU' },
            { key: 'name', label: 'Sản phẩm' },
            { key: 'wh', label: 'Kho' },
            { key: 'qty', label: 'Tồn kho', align: 'right' },
            { key: 'min', label: 'Định mức', align: 'right' },
            { key: 'val', label: 'Giá trị tồn', align: 'right' },
          ]}
          rows={ctx.products.map((p) => ({
            sku: p.sku,
            name: p.name,
            wh: p.warehouse,
            qty: p.qtyOnHand,
            min: p.minStock,
            val: fMoney((p.qtyOnHand || 0) * (p.costPrice || 0)),
          }))}
        />
      </div>
    );
  }

  if (dashboardId === 'log_purchase') {
    const poSpend = periodVendBills.reduce((s, b) => s + (b.totalAmount || 0), 0);
    const inMoves = periodMoves.filter((m) => m.moveType === 'in');
    const vendorMap = new Map<string, number>();
    periodVendBills.forEach((b) => {
      vendorMap.set(b.partnerName, (vendorMap.get(b.partnerName) || 0) + b.totalAmount);
    });

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Tổng giá trị mua hàng (HĐ NCC)" value={fMoney(poSpend)} />
          <KpiCard title="Số chứng từ NCC" value={formatNumber(periodVendBills.length)} />
          <KpiCard title="Phiếu nhập kho (Inbound)" value={formatNumber(inMoves.length)} />
          <KpiCard title="Phiếu nhập chờ kiểm đếm" value={formatNumber(inMoves.filter((m) => m.status === 'draft').length)} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Giá trị mua hàng theo Nhà cung cấp">
            <BarChart
              legend1="Giá trị hóa đơn NCC"
              data={Array.from(vendorMap.entries()).map(([label, value]) => ({
                label,
                value,
              }))}
              formatVal={(v) => fMoney(v)}
            />
          </ChartCard>
          <LeaderboardTable
            title="Hóa đơn mua hàng & Phiếu nhập (Nhấp để mở Kế toán)"
            barKey="amtNum"
            onRowClick={(r) => jump('accounting', 'invoices', String(r.ref))}
            columns={[
              { key: 'ref', label: 'Số chứng từ' },
              { key: 'vendor', label: 'Nhà cung cấp' },
              { key: 'source', label: 'PO nguồn' },
              { key: 'amt', label: 'Tổng tiền', align: 'right' },
            ]}
            rows={periodVendBills.map((b) => ({
              ref: b.invoiceNumber,
              vendor: b.partnerName,
              source: b.sourceOrderNumber || '—',
              amtNum: b.totalAmount,
              amt: fMoney(b.totalAmount),
            }))}
          />
        </div>
      </div>
    );
  }

  if (dashboardId === 'log_manufacturing') {
    const adjMoves = periodMoves.filter((m) => m.moveType === 'adjust');
    const inMoves = periodMoves.filter((m) => m.moveType === 'in');
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Phiếu nhập thành phẩm / điều chỉnh" value={formatNumber(adjMoves.length + inMoves.length)} />
          <KpiCard title="Tổng số lượng nhập / tạo mới" value={formatNumber(inMoves.reduce((s, m) => s + m.quantity, 0))} />
          <KpiCard title="Tổng SKU đang hoạt động" value={formatNumber(ctx.products.filter((p) => p.status === 'active').length)} />
          <KpiCard
            title="Giá vốn trung bình / SKU"
            value={fMoney(
              ctx.products.length
                ? ctx.products.reduce((s, p) => s + (p.costPrice || 0), 0) / ctx.products.length
                : 0
            )}
          />
        </div>
        <LeaderboardTable
          title="Danh sách vật tư & giá vốn thực tế (Nhấp để mở Kho)"
          barKey="qty"
          onRowClick={(r) => jump('inventory', 'products', String(r.sku))}
          columns={[
            { key: 'sku', label: 'SKU' },
            { key: 'name', label: 'Sản phẩm' },
            { key: 'qty', label: 'Tồn hiện tại', align: 'right' },
            { key: 'cost', label: 'Giá vốn', align: 'right' },
          ]}
          rows={ctx.products.map((p) => ({
            sku: p.sku,
            name: p.name,
            qty: p.qtyOnHand,
            cost: fMoney(p.costPrice),
          }))}
        />
      </div>
    );
  }

  // ---------------- DỊCH VỤ ----------------
  if (dashboardId === 'srv_project') {
    const todos = ctx.todoItems;
    const doneTodos = todos.filter((t) => t.status === 'done');
    const stageCounts = [
      { label: 'Hộp thư đến', value: todos.filter((t) => t.stage === 'inbox').length },
      { label: 'Hôm nay', value: todos.filter((t) => t.stage === 'today').length },
      { label: 'Tuần này', value: todos.filter((t) => t.stage === 'this_week').length },
      { label: 'Tháng này', value: todos.filter((t) => t.stage === 'this_month').length },
      { label: 'Sau này', value: todos.filter((t) => t.stage === 'later').length },
    ];
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Tổng nhiệm vụ (Việc cần làm)" value={formatNumber(todos.length)} />
          <KpiCard title="Đã hoàn thành" value={formatNumber(doneTodos.length)} />
          <KpiCard title="Đang mở" value={formatNumber(todos.length - doneTodos.length)} />
          <KpiCard title="Hoạt động CRM đã log" value={formatNumber(ctx.crmActivityLogs.length)} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Nhiệm vụ theo giai đoạn (Việc cần làm)">
            <BarChart legend1="Số nhiệm vụ" data={stageCounts} />
          </ChartCard>
          <ChartCard title="Trạng thái hoàn thành">
            <PieDonutChart
              slices={[
                { label: 'Hoàn tất', value: doneTodos.length, color: '#8CE99A' },
                { label: 'Đang mở', value: Math.max(0, todos.length - doneTodos.length), color: '#74C0FC' },
              ]}
            />
          </ChartCard>
        </div>
        <LeaderboardTable
          title="Danh sách nhiệm vụ thực tế (Nhấp để mở Việc cần làm)"
          barKey="prio"
          onRowClick={() => jump('todo')}
          columns={[
            { key: 'title', label: 'Nhiệm vụ' },
            { key: 'stage', label: 'Giai đoạn' },
            { key: 'due', label: 'Hạn' },
            { key: 'status', label: 'Trạng thái', align: 'right' },
          ]}
          rows={todos.map((t) => ({
            title: t.title,
            stage: t.stage,
            due: t.dueDate || '—',
            prio: t.priority + 1,
            status: t.status === 'done' ? 'Hoàn thành' : 'Đang mở',
          }))}
        />
      </div>
    );
  }

  if (dashboardId === 'srv_timesheet') {
    const apptHours =
      ctx.appointmentBookings.reduce((s, b) => s + (b.durationMinutes || 0), 0) / 60;
    const calHours = ctx.calendarEvents.reduce(
      (s, e) => s + Math.max(0, (e.endHour || 0) - (e.startHour || 0)),
      0
    );
    const leaveDays = ctx.leaveRequests
      .filter((l) => l.status === 'approved')
      .reduce((s, l) => s + (l.days || 0), 0);

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Giờ lịch hẹn khách hàng" value={`${apptHours.toFixed(1)}h`} subtitle={`${ctx.appointmentBookings.length} lượt đặt lịch`} />
          <KpiCard title="Giờ sự kiện trên Lịch" value={`${calHours.toFixed(1)}h`} subtitle={`${ctx.calendarEvents.length} sự kiện`} />
          <KpiCard title="Ngày nghỉ phép đã duyệt" value={`${leaveDays} ngày`} />
          <KpiCard title="Nhân sự đang hoạt động" value={formatNumber(ctx.employees.filter((e) => e.status === 'active').length)} />
        </div>
        <LeaderboardTable
          title="Lịch hẹn & Thời lượng phục vụ (Nhấp để mở Lịch hẹn)"
          barKey="mins"
          onRowClick={() => jump('appointments')}
          columns={[
            { key: 'title', label: 'Loại lịch hẹn' },
            { key: 'guest', label: 'Khách hàng' },
            { key: 'date', label: 'Ngày' },
            { key: 'mins', label: 'Phút', align: 'right' },
          ]}
          rows={ctx.appointmentBookings.map((b) => ({
            title: b.appointmentTitle,
            guest: b.guestName,
            date: b.date,
            mins: b.durationMinutes,
          }))}
        />
      </div>
    );
  }

  if (dashboardId === 'srv_helpdesk') {
    const ratings = ctx.appointmentRatings;
    const avgScore = ratings.length
      ? (ratings.reduce((s, r) => s + r.score, 0) / ratings.length).toFixed(1)
      : '0';
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Tổng đánh giá hài lòng" value={formatNumber(ratings.length)} />
          <KpiCard title="Điểm đánh giá trung bình" value={`${avgScore} / 5`} />
          <KpiCard title="Kênh trao đổi mở" value={formatNumber(ctx.discussChannels.length)} />
          <KpiCard title="Tin nhắn chưa đọc" value={formatNumber(ctx.discussChannels.reduce((s, c) => s + (c.unreadCount || 0), 0))} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Phân bổ mức độ hài lòng thực tế">
            <PieDonutChart
              slices={[
                { label: 'Hài lòng', value: ratings.filter((r) => r.sentiment === 'satisfied').length, color: '#8CE99A' },
                { label: 'Bình thường', value: ratings.filter((r) => r.sentiment === 'neutral').length, color: '#FFE066' },
                { label: 'Chưa hài lòng', value: ratings.filter((r) => r.sentiment === 'dissatisfied').length, color: '#FFA8A8' },
              ]}
            />
          </ChartCard>
          <LeaderboardTable
            title="Phản hồi đánh giá từ khách hàng (Nhấp để mở Lịch hẹn)"
            barKey="score"
            onRowClick={() => jump('appointments', 'report_ratings')}
            columns={[
              { key: 'guest', label: 'Khách hàng' },
              { key: 'appt', label: 'Dịch vụ' },
              { key: 'comment', label: 'Nhận xét' },
              { key: 'score', label: 'Điểm', align: 'right' },
            ]}
            rows={ratings.map((r) => ({
              guest: r.guestName,
              appt: r.appointmentTitle,
              comment: r.comment || '—',
              score: r.score,
            }))}
          />
        </div>
      </div>
    );
  }

  if (dashboardId === 'srv_phone') {
    const calls = ctx.discussCallHistory;
    const audioCalls = calls.filter((c) => c.hasAudio).length;
    const videoCalls = calls.filter((c) => c.hasVideo).length;
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Tổng cuộc gọi đã ghi nhận" value={formatNumber(calls.length)} />
          <KpiCard title="Cuộc gọi thoại (Audio)" value={formatNumber(audioCalls)} />
          <KpiCard title="Cuộc gọi Video" value={formatNumber(videoCalls)} />
          <KpiCard title="Cuộc gọi ghi chú CRM" value={formatNumber(ctx.crmActivityLogs.filter((l) => /gọi|call/i.test(l.activityType)).length)} />
        </div>
        <LeaderboardTable
          title="Lịch sử cuộc gọi thực tế (Nhấp để mở Thảo luận)"
          onRowClick={() => jump('discuss')}
          columns={[
            { key: 'conv', label: 'Cuộc hội thoại' },
            { key: 'start', label: 'Bắt đầu' },
            { key: 'end', label: 'Kết thúc' },
            { key: 'dur', label: 'Thời lượng', align: 'right' },
          ]}
          rows={calls.map((c) => ({
            conv: c.conversationName,
            start: c.startedAt,
            end: c.endedAt,
            dur: c.durationLabel,
          }))}
        />
      </div>
    );
  }

  // ---------------- MARKETING ----------------
  if (dashboardId === 'mkt_events') {
    const bookings = ctx.appointmentBookings;
    const types = ctx.appointmentTypes;
    const roomBooks = ctx.roomBookings.filter((r) => r.status !== 'cancelled');
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <KpiCard title="Loại lịch hẹn / Sự kiện" value={formatNumber(types.length)} />
          <KpiCard title="Lượt đăng ký tham dự" value={formatNumber(bookings.length)} />
          <KpiCard title="Lượt đặt phòng họp" value={formatNumber(roomBooks.length)} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Lượt đặt theo loại sự kiện / lịch hẹn">
            <BarChart
              legend1="Lượt đặt"
              data={types.map((t) => ({
                label: t.title,
                value: bookings.filter((b) => b.appointmentTypeId === t.id).length || t.bookingsCount || 0,
              }))}
            />
          </ChartCard>
          <LeaderboardTable
            title="Danh sách đặt lịch & sự kiện (Nhấp để mở Lịch hẹn)"
            onRowClick={() => jump('appointments')}
            columns={[
              { key: 'title', label: 'Loại sự kiện' },
              { key: 'guest', label: 'Khách tham dự' },
              { key: 'date', label: 'Ngày' },
              { key: 'status', label: 'Trạng thái', align: 'right' },
            ]}
            rows={bookings.map((b) => ({
              title: b.appointmentTitle,
              guest: b.guestName,
              date: b.date,
              status: b.status,
            }))}
          />
        </div>
      </div>
    );
  }

  if (dashboardId === 'mkt_email') {
    const emailContacts = ctx.contacts.filter((c) => Boolean(c.email));
    const emailLogs = ctx.crmActivityLogs.filter((l) => /email/i.test(l.activityType));
    const minedLeads = ctx.crmLeadMiningRequests.reduce((s, m) => s + (m.leadCount || 0), 0);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Liên hệ có Email" value={formatNumber(emailContacts.length)} />
          <KpiCard title="Hoạt động Email CRM" value={formatNumber(emailLogs.length)} />
          <KpiCard title="Lead đã khai thác" value={formatNumber(minedLeads)} />
          <KpiCard title="Tổng liên hệ CRM & Danh bạ" value={formatNumber(ctx.contacts.length)} />
        </div>
        <LeaderboardTable
          title="Danh bạ có Email (Nhấp để mở Liên hệ)"
          onRowClick={(r) => jump('contacts', 'contacts', String(r.name))}
          columns={[
            { key: 'name', label: 'Tên liên hệ' },
            { key: 'email', label: 'Email' },
            { key: 'industry', label: 'Ngành' },
          ]}
          rows={emailContacts.map((c) => ({
            name: c.name,
            email: c.email,
            industry: c.industryName || '—',
          }))}
        />
      </div>
    );
  }

  // ---------------- TRANG WEB ----------------
  if (dashboardId === 'web_livechat' || dashboardId === 'web_livechat_ongoing') {
    const liveChannels = ctx.discussChannels.filter(
      (c) => c.channelType === 'livechat' || c.channelType === 'whatsapp' || c.channelType === 'chat'
    );
    const unreadTotal = liveChannels.reduce((s, c) => s + (c.unreadCount || 0), 0);
    const ratings = ctx.appointmentRatings;
    const satPct = ratings.length
      ? Math.round((ratings.filter((r) => r.sentiment === 'satisfied').length / ratings.length) * 100)
      : 0;

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Kênh trò chuyện / LiveChat" value={formatNumber(liveChannels.length)} />
          <KpiCard title="Tin nhắn chưa đọc" value={formatNumber(unreadTotal)} />
          <KpiCard title="Kênh đã tham gia" value={formatNumber(liveChannels.filter((c) => c.isJoined).length)} />
          <KpiCard title="Tỷ lệ đánh giá hài lòng" value={`${satPct}%`} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <GaugeDialChart
            title="Mức độ hài lòng khách hàng"
            valueLabel={`${satPct}%`}
            ratio={satPct / 100}
            subtitle={`Tính trên ${ratings.length} lượt đánh giá thực tế`}
            benchmark="Mục tiêu > 90%"
          />
          <div className="lg:col-span-2">
            <LeaderboardTable
              title="Danh sách kênh Live Chat & Thảo luận (Nhấp để mở Thảo luận)"
              barKey="unread"
              onRowClick={() => jump('discuss')}
              columns={[
                { key: 'name', label: 'Kênh / Khách hàng' },
                { key: 'type', label: 'Loại' },
                { key: 'last', label: 'Tin nhắn cuối' },
                { key: 'unread', label: 'Chưa đọc', align: 'right' },
              ]}
              rows={ctx.discussChannels.map((c) => ({
                name: c.name,
                type: c.channelType,
                last: c.lastMessage || '—',
                unread: c.unreadCount || 0,
              }))}
            />
          </div>
        </div>
      </div>
    );
  }

  if (dashboardId === 'web_ecommerce') {
    const ecomOrders = ctx.salesOrders.filter(
      (o) =>
        o.status !== 'cancelled' &&
        (/web|trang web|shopee|lazada|tiktok|amazon/i.test(o.teamName || '') ||
          /web|shopee|lazada|tiktok|amazon/i.test(o.notes || ''))
    );
    const ecomRev = ecomOrders.reduce((s, o) => s + o.totalAmount, 0);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Sàn TMĐT đã kết nối" value={formatNumber(ctx.salesMarketplaces.length)} />
          <KpiCard title="Sản phẩm niêm yết Amazon/Sàn" value={formatNumber(ctx.salesAmazonOffers.length)} />
          <KpiCard title="Đơn hàng Web / Sàn" value={formatNumber(ecomOrders.length)} />
          <KpiCard title="Doanh thu Web / Sàn" value={fMoney(ecomRev)} />
        </div>
        <LeaderboardTable
          title="Gian hàng & Sàn thương mại điện tử (Nhấp để mở Bán hàng)"
          onRowClick={() => jump('sales', 'mkt_lazada_shops')}
          columns={[
            { key: 'platform', label: 'Nền tảng' },
            { key: 'name', label: 'Tên gian hàng' },
            { key: 'region', label: 'Khu vực' },
            { key: 'status', label: 'Trạng thái', align: 'right' },
          ]}
          rows={ctx.salesMarketplaces.map((m) => ({
            platform: m.platform.toUpperCase(),
            name: m.name,
            region: m.region,
            status: m.status,
          }))}
        />
      </div>
    );
  }

  // ---------------- NHÂN SỰ ----------------
  const empCount = ctx.employees.length;
  const totalBasePayroll = ctx.employees.reduce((s, e) => s + (e.baseSalary || 0), 0);

  if (dashboardId === 'hr_payroll') {
    const avgSalary = empCount > 0 ? totalBasePayroll / empCount : 0;

    const groupMap = new Map<string, number>();
    ctx.employees.forEach((e) => {
      const key =
        salaryGroupBy === 'dept'
          ? e.department || 'Chưa phân phòng'
          : salaryGroupBy === 'job'
          ? e.jobTitle || 'Chưa gán chức danh'
          : salaryGroupBy === 'contract'
          ? e.contractType === 'full_time'
            ? 'Toàn thời gian'
            : e.contractType === 'probation'
            ? 'Thử việc'
            : 'Bán thời gian'
          : e.status === 'active'
          ? 'Đang làm việc'
          : e.status === 'on_leave'
          ? 'Nghỉ phép'
          : 'Đã nghỉ';
      groupMap.set(key, (groupMap.get(key) || 0) + (e.baseSalary || 0));
    });

    const salaryAnalysisData = Array.from(groupMap.entries()).map(([label, value]) => ({
      label,
      value,
    }));

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiCard compact title="Tổng quỹ lương cơ bản / tháng" value={fMoney(totalBasePayroll)} />
          <KpiCard compact title="Tổng nhân sự (FTE)" value={formatNumber(empCount)} />
          <KpiCard compact title="Lương cơ bản trung bình" value={fMoney(avgSalary)} />
          <KpiCard compact title="Đơn nghỉ phép chờ duyệt" value={formatNumber(ctx.leaveRequests.filter((l) => l.status === 'pending').length)} />
        </div>
        <ChartCard
          title="Phân tích quỹ lương thực tế"
          rightSlot={
            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              {(
                [
                  ['dept', 'Theo Phòng ban'],
                  ['job', 'Theo Chức danh'],
                  ['contract', 'Theo Hợp đồng'],
                  ['status', 'Theo Trạng thái'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSalaryGroupBy(id)}
                  className={`px-2 py-1 rounded-xs font-medium cursor-pointer transition-colors ${
                    salaryGroupBy === id
                      ? 'bg-white text-teal-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        >
          <BarChart
            legend1="Tổng lương cơ bản"
            color="#74C0FC"
            data={salaryAnalysisData}
            formatVal={(v) => fMoney(v)}
          />
        </ChartCard>
        <LeaderboardTable
          title="Bảng lương nhân sự hiện tại (Nhấp để mở Nhân sự)"
          barKey="salNum"
          onRowClick={(r) => jump('hr', 'employees', String(r.code))}
          columns={[
            { key: 'code', label: 'Mã NV' },
            { key: 'name', label: 'Họ và tên' },
            { key: 'dept', label: 'Phòng ban' },
            { key: 'sal', label: 'Lương cơ bản', align: 'right' },
          ]}
          rows={ctx.employees.map((e) => ({
            code: e.empCode,
            name: e.fullName,
            dept: e.department,
            salNum: e.baseSalary,
            sal: fMoney(e.baseSalary),
          }))}
        />
      </div>
    );
  }

  // hr_employee
  const deptsCount = new Set(ctx.employees.map((e) => e.department).filter(Boolean)).size;
  const deptCounts = new Map<string, number>();
  ctx.employees.forEach((e) => {
    const d = e.department || 'Khác';
    deptCounts.set(d, (deptCounts.get(d) || 0) + 1);
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard title="Tổng nhân sự (FTE)" value={formatNumber(empCount)} />
        <KpiCard title="Số phòng ban" value={formatNumber(deptsCount)} />
        <KpiCard title="Đơn nghỉ phép trong kỳ" value={formatNumber(ctx.leaveRequests.length)} />
        <KpiCard title="Nhân sự đang hoạt động" value={formatNumber(ctx.employees.filter((e) => e.status === 'active').length)} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Nhân sự theo Phòng ban">
          <BarChart
            legend1="Số nhân sự"
            data={Array.from(deptCounts.entries()).map(([label, value]) => ({
              label,
              value,
            }))}
          />
        </ChartCard>
        <ChartCard title="Trạng thái đơn nghỉ phép">
          <PieDonutChart
            slices={[
              { label: 'Đã duyệt', value: ctx.leaveRequests.filter((l) => l.status === 'approved').length, color: '#8CE99A' },
              { label: 'Chờ duyệt', value: ctx.leaveRequests.filter((l) => l.status === 'pending').length, color: '#FFE066' },
              { label: 'Từ chối', value: ctx.leaveRequests.filter((l) => l.status === 'refused').length, color: '#FFA8A8' },
            ]}
          />
        </ChartCard>
      </div>
      <LeaderboardTable
        title="Danh sách Nhân viên (Nhấp để mở Nhân sự)"
        onRowClick={(r) => jump('hr', 'employees', String(r.code))}
        columns={[
          { key: 'code', label: 'Mã NV' },
          { key: 'name', label: 'Họ và tên' },
          { key: 'dept', label: 'Phòng ban' },
          { key: 'job', label: 'Chức danh' },
          { key: 'join', label: 'Ngày vào', align: 'right' },
        ]}
        rows={ctx.employees.map((e) => ({
          code: e.empCode,
          name: e.fullName,
          dept: e.department,
          job: e.jobTitle,
          join: e.joinDate,
        }))}
      />
    </div>
  );
};
