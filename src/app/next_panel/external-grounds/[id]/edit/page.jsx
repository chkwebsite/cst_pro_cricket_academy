import ExternalGroundForm from "../../ExternalGroundForm";

export default async function EditExternalGroundPage({ params }) {
    const { id } = await params;
    return (
        <div className="container-fluid py-3">
            <ExternalGroundForm id={id} />
        </div>
    );
}
