import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AdminAuthService, AdminPrincipal } from './admin-auth.service';
import { AdminGuard, AnyAdmin, CurrentAdmin, RequestId, RequirePermission } from './admin.guard';
import { AdminOpsService } from './admin-ops.service';
import { PlayersAdminService } from './players-admin.service';
import { BalanceService } from '../balance/balance.service';
import { ROLE_PERMISSIONS } from './permissions';

@Controller('admin/v1')
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}
  @Post('auth/login') @HttpCode(200)
  login(@Body() b: { email?: string; password?: string }, @RequestId() rid?: string) { return this.auth.login(b?.email ?? '', b?.password ?? '', rid); }

  @UseGuards(AdminGuard) @AnyAdmin() @Post('auth/logout') @HttpCode(204)
  async logout(@CurrentAdmin() a: AdminPrincipal, @RequestId() rid?: string) { await this.auth.logout(a, rid); }

  @UseGuards(AdminGuard) @AnyAdmin() @Get('me')
  me(@CurrentAdmin() a: AdminPrincipal) { return { ...a, permissions: ROLE_PERMISSIONS[a.role] }; }
}

@UseGuards(AdminGuard)
@Controller('admin/v1')
export class AdminController {
  constructor(private readonly ops: AdminOpsService, private readonly players: PlayersAdminService, private readonly balance: BalanceService) {}

  // ---- dashboard / audit / flags / admins
  @RequirePermission('dashboard:read') @Get('dashboard') dashboard() { return this.ops.dashboard(); }

  @RequirePermission('audit:read') @Get('audit')
  audit(@Query() q: any) { return this.ops.auditList({ ...q, limit: q.limit ? Number(q.limit) : undefined }); }

  @RequirePermission('flags:read') @Get('flags') flags() { return this.ops.flags(); }
  @RequirePermission('flags:write') @Put('flags/:key')
  setFlag(@CurrentAdmin() a: AdminPrincipal, @Param('key') key: string, @Body() b: { enabled?: boolean }, @RequestId() rid?: string) { return this.ops.setFlag(a, key, b?.enabled as boolean, rid); }

  @RequirePermission('admin:manage') @Get('admins') admins() { return this.ops.listAdmins(); }
  @RequirePermission('admin:manage') @Post('admins')
  createAdmin(@CurrentAdmin() a: AdminPrincipal, @Body() b: any, @RequestId() rid?: string) { return this.ops.createAdmin(a, b, rid); }
  @RequirePermission('admin:manage') @Patch('admins/:id')
  updateAdmin(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @Body() b: any, @RequestId() rid?: string) { return this.ops.updateAdmin(a, id, b, rid); }

  // ---- balance config (versioned data, maker-checker publish)
  @RequirePermission('config:read') @Get('configs') configs() { return this.balance.list(); }
  @RequirePermission('config:read') @Get('configs/published') async published() { const p = await this.balance.getPublished(); return { id: p.id, version: p.version, config: p.config }; }
  @RequirePermission('config:read') @Get('configs/:id') config(@Param('id') id: string) { return this.balance.get(id); }
  @RequirePermission('config:read') @Get('configs/:id/diff') diff(@Param('id') id: string, @Query('against') against?: string) { return this.balance.diff(id, against); }
  @RequirePermission('config:read') @Get('configs/:id/analytics') analytics(@Param('id') id: string) { return this.balance.analytics(id); }
  @RequirePermission('config:read') @Post('configs/:id/validate') @HttpCode(200) validate(@Param('id') id: string) { return this.balance.validate(id); }

  @RequirePermission('config:write') @Post('configs')
  createDraft(@CurrentAdmin() a: AdminPrincipal, @Body() b: { baseId?: string; label?: string; notes?: string }) { return this.balance.createDraft(a, b ?? {}); }
  @RequirePermission('config:write') @Put('configs/:id')
  updateDraft(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @Body() b: { payload?: unknown; label?: string; notes?: string }) { return this.balance.updateDraft(a, id, b ?? {}); }
  @RequirePermission('config:write') @Post('configs/:id/submit') @HttpCode(200)
  submit(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string) { return this.balance.submit(a, id); }
  @RequirePermission('config:approve') @Post('configs/:id/approve') @HttpCode(200)
  approve(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @Body() b: { note?: string }) { return this.balance.approve(a, id, b?.note); }
  @RequirePermission('config:approve') @Post('configs/:id/reject') @HttpCode(200)
  reject(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @Body() b: { note?: string }) { return this.balance.reject(a, id, b?.note); }

  // ---- players & wallet
  @RequirePermission('player:read') @Get('players') searchPlayers(@CurrentAdmin() a: AdminPrincipal, @Query() q: any) { return this.players.search(a, { query: q.query, page: q.page ? Number(q.page) : undefined, pageSize: q.pageSize ? Number(q.pageSize) : undefined }); }
  @RequirePermission('player:read') @Get('players/:id') playerDetail(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @RequestId() rid?: string) { return this.players.detail(a, id, rid); }
  @RequirePermission('player:read') @Get('players/:id/ledger') playerLedger(@Param('id') id: string, @Query() q: any) { return this.players.ledger(id, { currency: q.currency, before: q.before, limit: q.limit ? Number(q.limit) : undefined }); }
  @RequirePermission('wallet:adjust') @Post('players/:id/adjustments')
  adjust(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @Body() b: any, @RequestId() rid?: string) { return this.players.requestAdjustment(a, id, b ?? {}, rid); }
  @RequirePermission('player:ban') @Post('players/:id/status') @HttpCode(200)
  setStatus(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @Body() b: any, @RequestId() rid?: string) { return this.players.setStatus(a, id, b ?? {}, rid); }

  @RequirePermission('player:read') @Get('adjustments') adjustments(@Query('status') status?: string) { return this.players.listAdjustments(status); }
  @RequirePermission('wallet:approve') @Post('adjustments/:id/approve') @HttpCode(200)
  approveAdj(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @Body() b: { note?: string }, @RequestId() rid?: string) { return this.players.decide(a, id, true, b?.note, rid); }
  @RequirePermission('wallet:approve') @Post('adjustments/:id/reject') @HttpCode(200)
  rejectAdj(@CurrentAdmin() a: AdminPrincipal, @Param('id') id: string, @Body() b: { note?: string }, @RequestId() rid?: string) { return this.players.decide(a, id, false, b?.note, rid); }
}
