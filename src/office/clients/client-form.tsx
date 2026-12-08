// Formulários de cliente: cadastro completo (painel lateral, com endereço opcional), cadastro rápido (só nome e
// telefone, do formulário da O.S.) e edição dos dados (02, com fantasia, CPF/CNPJ e email do R9). React Hook Form + Zod, com o endereço de address-schema.ts.
import { zodResolver } from '@hookform/resolvers/zod';
import * as React from 'react';
import { Controller, FormProvider, useForm, useFormContext } from 'react-hook-form';
import { z } from 'zod';
import { FormDialog, FormPanel } from '@/components/dialogs';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { formatDocument, formatPhone } from '@/lib/format';
import { optionalDocument, optionalEmail, requiredText } from '@/lib/forms';
import { t } from '@/lib/i18n';
import { LONG_TEXT_MAX, SHORT_TEXT_MAX } from '@/lib/input';
import type { ClientWithPrivate } from '@/lib/views';
import { createClient, updateClient } from '../api';
import { useOfficeAction } from '../session';
import { useCreateId, useStayOpen } from '../shared';
import { AddressFields } from './address-form';
import { type AddressDraft, addressSchema, draftToInput, emptyAddress } from './address-schema';

const clientSchema = z.object({
  name: requiredText(t('office.common.fieldRequired')),
  trade_name: z.string(),
  phone: z.string(),
  document: optionalDocument(t('office.clientForm.documentInvalid')),
  email: optionalEmail(t('office.clientForm.emailInvalid')),
  notes: z.string(),
});
type ClientValues = z.infer<typeof clientSchema>;

const emptyClient: ClientValues = { name: '', trade_name: '', phone: '', document: '', email: '', notes: '' };

// O endereço só conta com "cadastrar endereço" marcado; os erros de cada campo dele aparecem no AddressFields.
const newClientSchema = clientSchema
  .extend({ withAddress: z.boolean(), address: z.custom<AddressDraft>() })
  .superRefine((value, ctx) => {
    if (value.withAddress && !addressSchema.safeParse(value.address).success) {
      ctx.addIssue({ code: 'custom', path: ['address'], message: t('office.common.fieldRequired') });
    }
  });
type NewClientValues = z.infer<typeof newClientSchema>;

/** Um campo de texto opcional do cadastro, com o erro de formato embaixo. */
function OptionalField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <Field data-invalid={Boolean(error) || undefined}>
      <FieldLabel htmlFor={id}>
        {label} <span className="font-normal text-muted-foreground">{t('office.common.optional')}</span>
      </FieldLabel>
      {children}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

/**
 * Nome, telefone e observações, ligados ao formulário de quem os usa (FormProvider). `full` acrescenta fantasia,
 * CPF/CNPJ e email (o cadastro rápido da O.S. fica só com nome e telefone).
 */
function ClientFields({ withNotes = true, full = true }: { withNotes?: boolean; full?: boolean }) {
  const id = React.useId();
  const { register, setValue, formState } = useFormContext<ClientValues>();
  const nameError = formState.errors.name?.message;
  const documentError = formState.errors.document?.message;
  const emailError = formState.errors.email?.message;
  return (
    <FieldGroup className="gap-4">
      <Field data-invalid={Boolean(nameError) || undefined}>
        <FieldLabel htmlFor={`${id}-name`}>{t('office.clientForm.name')}</FieldLabel>
        <Input
          id={`${id}-name`}
          maxLength={SHORT_TEXT_MAX}
          autoFocus
          placeholder={t('office.clientForm.namePlaceholder')}
          aria-invalid={Boolean(nameError) || undefined}
          {...register('name')}
        />
        {nameError && <FieldError>{nameError}</FieldError>}
      </Field>
      {full && (
        <OptionalField id={`${id}-trade-name`} label={t('office.clientForm.tradeName')}>
          <Input
            id={`${id}-trade-name`}
            maxLength={SHORT_TEXT_MAX}
            placeholder={t('office.clientForm.tradeNamePlaceholder')}
            {...register('trade_name')}
          />
        </OptionalField>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-phone`}>
          {t('office.clientForm.phone')}{' '}
          <span className="font-normal text-muted-foreground">{t('office.common.optional')}</span>
        </FieldLabel>
        <Input
          id={`${id}-phone`}
          maxLength={SHORT_TEXT_MAX}
          type="tel"
          inputMode="tel"
          placeholder={t('office.clientForm.phonePlaceholder')}
          {...register('phone', {
            onBlur: (event: React.FocusEvent<HTMLInputElement>) =>
              event.target.value && setValue('phone', formatPhone(event.target.value)),
          })}
        />
      </Field>
      {full && (
        <div className="grid gap-4 sm:grid-cols-2">
          <OptionalField id={`${id}-document`} label={t('office.clientForm.document')} error={documentError}>
            <Input
              id={`${id}-document`}
              maxLength={SHORT_TEXT_MAX}
              inputMode="numeric"
              placeholder={t('office.clientForm.documentPlaceholder')}
              aria-invalid={Boolean(documentError) || undefined}
              {...register('document', {
                onBlur: (event: React.FocusEvent<HTMLInputElement>) =>
                  event.target.value && setValue('document', formatDocument(event.target.value)),
              })}
            />
          </OptionalField>
          <OptionalField id={`${id}-email`} label={t('office.clientForm.email')} error={emailError}>
            <Input
              id={`${id}-email`}
              maxLength={SHORT_TEXT_MAX}
              type="email"
              inputMode="email"
              placeholder={t('office.clientForm.emailPlaceholder')}
              aria-invalid={Boolean(emailError) || undefined}
              {...register('email')}
            />
          </OptionalField>
        </div>
      )}
      {withNotes && (
        <Field>
          <FieldLabel htmlFor={`${id}-notes`}>
            {t('office.clientForm.notes')}{' '}
            <span className="font-normal text-muted-foreground">{t('office.common.optional')}</span>
          </FieldLabel>
          <Textarea
            id={`${id}-notes`}
            maxLength={LONG_TEXT_MAX}
            rows={3}
            placeholder={t('office.clientForm.notesPlaceholder')}
            {...register('notes')}
          />
        </Field>
      )}
    </FieldGroup>
  );
}

/** Cadastro completo, no painel lateral da lista de clientes. */
export function NewClientPanel({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (clientId: string) => void;
}) {
  const run = useOfficeAction();
  const [handleOpenChange, stayOpen] = useStayOpen(onOpenChange);
  const form = useForm<NewClientValues>({
    resolver: zodResolver(newClientSchema),
    defaultValues: { ...emptyClient, withAddress: false, address: emptyAddress },
  });
  const id = useCreateId(open);
  const { reset } = form;
  React.useEffect(() => {
    if (open) reset({ ...emptyClient, withAddress: false, address: emptyAddress });
  }, [open, reset]);
  const withAddress = form.watch('withAddress');

  const submit = form.handleSubmit(async ({ withAddress, address, ...client }) => {
    const result = await run(t('office.clientForm.create'), () =>
      createClient({ id, ...client, address: withAddress ? draftToInput(address) : null }),
    );
    if (result.ok) onCreated(result.value.client_id);
    else stayOpen();
  }, stayOpen);

  return (
    <FormPanel
      open={open}
      onOpenChange={handleOpenChange}
      title={t('office.clientForm.newTitle')}
      description={t('office.clientForm.newDescription')}
      submitLabel={t('office.clientForm.create')}
      size="lg"
      onSubmit={() => submit()}
    >
      <FormProvider {...form}>
        <div className="flex flex-col gap-5">
          <ClientFields />
          <Separator />
          {/* biome-ignore lint/a11y/noLabelWithoutControl: o Checkbox do Base UI é o controle dentro do label */}
          <label className="flex items-center gap-2 text-sm font-medium">
            <Controller
              control={form.control}
              name="withAddress"
              render={({ field }) => (
                <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              )}
            />
            {t('office.clientForm.withAddress')}
          </label>
          {withAddress && (
            <Controller
              control={form.control}
              name="address"
              render={({ field }) => (
                <AddressFields value={field.value} onChange={field.onChange} showErrors={form.formState.isSubmitted} />
              )}
            />
          )}
        </div>
      </FormProvider>
    </FormPanel>
  );
}

/** Cadastro rápido no formulário da O.S. (02: só nome e telefone, sem endereço). */
export function QuickClientDialog({
  open,
  onOpenChange,
  initialName,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName: string;
  onCreated: (clientId: string) => void;
}) {
  const run = useOfficeAction();
  const [handleOpenChange, stayOpen] = useStayOpen(onOpenChange);
  const form = useForm<ClientValues>({ resolver: zodResolver(clientSchema), defaultValues: emptyClient });
  const id = useCreateId(open);
  const { reset } = form;
  React.useEffect(() => {
    if (open) reset({ ...emptyClient, name: initialName });
  }, [open, initialName, reset]);

  const submit = form.handleSubmit(async ({ name, phone }) => {
    const result = await run(t('office.orderForm.quickClientAction'), () =>
      createClient({ id, name, phone, trade_name: null, document: null, email: null, notes: null, address: null }),
    );
    if (result.ok) onCreated(result.value.client_id);
    else stayOpen();
  }, stayOpen);

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t('office.orderForm.quickClientTitle')}
      description={t('office.orderForm.quickClientDescription')}
      submitLabel={t('office.orderForm.quickClientAction')}
      size="sm"
      onSubmit={() => submit()}
    >
      <FormProvider {...form}>
        <ClientFields withNotes={false} full={false} />
      </FormProvider>
    </FormDialog>
  );
}

/** Edição dos dados do cliente (updates diretos de `clients` e `client_private`). */
export function EditClientDialog({
  open,
  onOpenChange,
  client,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client: ClientWithPrivate;
}) {
  const run = useOfficeAction();
  const [handleOpenChange, stayOpen] = useStayOpen(onOpenChange);
  const form = useForm<ClientValues>({ resolver: zodResolver(clientSchema), defaultValues: emptyClient });
  const { reset } = form;
  React.useEffect(() => {
    if (!open) return;
    reset({
      name: client.name,
      trade_name: client.trade_name ?? '',
      phone: client.phone ? formatPhone(client.phone) : '',
      document: formatDocument(client.private?.document),
      email: client.private?.email ?? '',
      notes: client.notes ?? '',
    });
  }, [open, client, reset]);

  const submit = form.handleSubmit(async (values) => {
    const result = await run(t('office.clientForm.editTitle'), () => updateClient(client.id, values));
    if (!result.ok) stayOpen();
  }, stayOpen);

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t('office.clientForm.editTitle')}
      submitLabel={t('office.common.saveChanges')}
      onSubmit={() => submit()}
    >
      <FormProvider {...form}>
        <ClientFields />
      </FormProvider>
    </FormDialog>
  );
}
