-- Restore durable quota operations removed by 20261213220000_006, whose
-- claim_request_limits constraint list omitted the batch, recovery, brand
-- analytics and finance slots (T15/T17/T18) while adding reward_redeem.
-- Union of every registered operation; existing rows all satisfy this list.
alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check check(operation in
 ('claim_upload','evidence_read','claim_identify','review_read','review_decision','claim_confirm','token_reissue','partner_lookup','partner_verify','batch_command','batch_read','recovery_upload','brand_read','brand_command','reward_redeem'));
