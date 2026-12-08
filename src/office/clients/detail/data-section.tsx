// Dados do cliente: razão social e fantasia, telefone com WhatsApp e ligar, CPF/CNPJ, email, observações e cliente
// desde (02).
import { ContactActions } from '@/components/address-block';
import { DetailItem, DetailList, Section } from '@/components/section';
import { formatDate, formatDocument } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useOffice } from '../../session';
import type { ClientWithOpenOrders } from './client';

export function ClientDataSection({ client: c }: { client: ClientWithOpenOrders }) {
  const { timeZone } = useOffice();
  return (
    <Section title={t('office.clientDetail.sectionData')}>
      <DetailList columns={1}>
        {c.trade_name && (
          <>
            <DetailItem label={t('office.clientDetail.tradeName')}>{c.trade_name}</DetailItem>
            <DetailItem label={t('office.clientDetail.legalName')}>{c.name}</DetailItem>
          </>
        )}
        <DetailItem label={t('office.clientDetail.phone')}>
          {c.phone ? (
            <ContactActions phone={c.phone} showNumber className="pt-1" />
          ) : (
            <span className="text-muted-foreground">{t('office.clientDetail.noPhone')}</span>
          )}
        </DetailItem>
        {c.private?.document && (
          <DetailItem label={t('office.clientDetail.document')}>{formatDocument(c.private.document)}</DetailItem>
        )}
        {c.private?.email && (
          <DetailItem label={t('office.clientDetail.email')}>
            <a href={`mailto:${c.private.email}`} className="underline-offset-4 hover:underline">
              {c.private.email}
            </a>
          </DetailItem>
        )}
        <DetailItem label={t('office.clientDetail.notes')}>
          {c.notes ?? <span className="text-muted-foreground">{t('office.clientDetail.noNotes')}</span>}
        </DetailItem>
        <DetailItem label={t('office.clientDetail.since')}>{formatDate(c.created_at, timeZone)}</DetailItem>
      </DetailList>
    </Section>
  );
}
